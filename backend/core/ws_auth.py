"""Authentication for the WebSocket channels (/ws/incidents and /ws/guardians).

A client proves who it is in one of two ways:
  1. ?token=<access token> in the connection URL (refused at the handshake if invalid), or
  2. no token in the URL, then a first text message {"type": "auth", "token": "<access token>"}
     within AUTH_TIMEOUT_SECONDS. The server answers {"event": "AUTH_OK"}; otherwise it closes
     the socket with code 1008. Prefer this form: servers log URLs, so a token in the URL can
     end up in logs.
The user must exist, be active, and have a role allowed on the channel. A connection is only
added to the broadcast list after this succeeds.
"""
import asyncio
import json
from typing import Iterable, Optional

from fastapi import WebSocket, WebSocketDisconnect
import jwt
from jwt import InvalidTokenError

from core.config import settings
from core.database import get_db

AUTH_TIMEOUT_SECONDS = 5
POLICY_VIOLATION = 1008


def staff_roles():
    from model.database_models import UserRole
    return (UserRole.ADMIN, UserRole.DISPATCHER)


def guardian_channel_roles():
    from model.database_models import UserRole
    return (UserRole.ADMIN, UserRole.DISPATCHER, UserRole.GUARDIAN)


def _allowed_user_id(token, allowed_roles: Iterable) -> Optional[int]:
    from model.database_models import User

    if not isinstance(token, str) or not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = int(payload.get("sub"))
    except (InvalidTokenError, TypeError, ValueError):
        return None
    gen = get_db()
    db = next(gen)
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if user is None or user.is_active is False or user.role not in tuple(allowed_roles):
            return None
        return user.id
    finally:
        gen.close()


async def authenticate_websocket(websocket: WebSocket, allowed_roles: Iterable) -> Optional[int]:
    """Return the user id after accepting the connection, or None after refusing it."""
    token = websocket.query_params.get("token")
    if token:
        user_id = _allowed_user_id(token, allowed_roles)
        if user_id is None:
            await websocket.close(code=POLICY_VIOLATION)  # refused before the handshake completes
            return None
        await websocket.accept()
        return user_id

    await websocket.accept()
    token = None
    try:
        raw = await asyncio.wait_for(websocket.receive_text(), timeout=AUTH_TIMEOUT_SECONDS)
        message = json.loads(raw)
        if isinstance(message, dict) and message.get("type") == "auth":
            token = message.get("token")
    except (asyncio.TimeoutError, ValueError, KeyError, WebSocketDisconnect, RuntimeError):
        token = None
    user_id = _allowed_user_id(token, allowed_roles)
    if user_id is None:
        try:
            await websocket.close(code=POLICY_VIOLATION)
        except RuntimeError:
            pass
        return None
    await websocket.send_json({"event": "AUTH_OK"})
    return user_id


def is_staff_user(user_id) -> bool:
    """True for an active admin or dispatcher. Any doubt (unknown user, no id) gives False."""
    from model.database_models import User

    if not isinstance(user_id, int) or isinstance(user_id, bool):
        return False
    gen = get_db()
    db = next(gen)
    try:
        user = db.query(User).filter(User.id == user_id).first()
        return bool(user is not None and user.is_active is not False and user.role in staff_roles())
    finally:
        gen.close()
