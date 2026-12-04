import logging
from typing import Dict, List

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from core.ws_auth import authenticate_websocket

logger = logging.getLogger("bachao.ws")

router = APIRouter()


class OrganizationConnectionManager:
    """Connections of signed-in members, by user id. A message carries "user_ids": only those users get it
    (the key is removed before sending), so an alert reaches exactly the members whose role allows it."""

    def __init__(self):
        self.connections: Dict[int, List[WebSocket]] = {}

    def add(self, user_id: int, websocket: WebSocket):
        # Called only after the client has been authenticated.
        self.connections.setdefault(user_id, []).append(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket):
        sockets = self.connections.get(user_id, [])
        try:
            sockets.remove(websocket)
        except ValueError:
            pass
        if not sockets:
            self.connections.pop(user_id, None)

    async def broadcast(self, message: dict):
        user_ids = message.get("user_ids", [])
        payload = {k: v for k, v in message.items() if k != "user_ids"}
        for user_id in user_ids:
            for ws in list(self.connections.get(user_id, [])):
                try:
                    await ws.send_json(payload)
                except Exception:
                    self.disconnect(user_id, ws)


manager = OrganizationConnectionManager()


@router.websocket("/organizations")
async def organizations_ws(websocket: WebSocket):
    # Any signed-in user may connect; what they receive is decided when an alert is sent.
    from model.database_models import UserRole
    user_id = await authenticate_websocket(websocket, tuple(UserRole))
    if user_id is None:
        return
    manager.add(user_id, websocket)
    try:
        while True:
            await websocket.receive_text()  # keep alive
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(user_id, websocket)
