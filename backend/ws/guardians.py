import logging
from typing import List

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from core.ws_auth import authenticate_websocket, guardian_channel_roles, is_staff_user

logger = logging.getLogger("bachao.ws")

router = APIRouter()

# These events carry the incident position, so they go only to staff and to the guardians the search found
# (the "guardians" list of the event). Every other event goes to every connection.
TARGETED_EVENTS = ("GUARDIANS_PINGED", "INCIDENT_ESCALATED")


class GuardianConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.identity = {}  # websocket -> (user id or None, is staff)

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def add(self, websocket: WebSocket, user_id=None, is_staff: bool = False):
        # Called only after the client has been authenticated. Without an identity a connection
        # gets only the events that are not aimed at nearby guardians.
        self.active_connections.append(websocket)
        self.identity[websocket] = (user_id, bool(is_staff))

    def disconnect(self, websocket: WebSocket):
        self.identity.pop(websocket, None)
        try:
            self.active_connections.remove(websocket)
        except ValueError:
            pass  # already removed, for example pruned after a failed send

    async def broadcast(self, message: dict):
        dead = []
        targets = list(self.active_connections)
        if isinstance(message, dict) and message.get("event") == "ASSIGNMENT_CLOSED":
            user_id = message.get("guardian_user_id")
            targets = [
                ws for ws in targets
                if isinstance(user_id, int)
                and self.identity.get(ws, (None, False))[0] == user_id
            ]
        if isinstance(message, dict) and message.get("event") in TARGETED_EVENTS:
            listed = message.get("guardians")
            near = set()
            for g in listed if isinstance(listed, list) else []:
                if isinstance(g, dict) and isinstance(g.get("user_id"), int):
                    near.add(g["user_id"])
            targets = [
                ws for ws in targets
                if self.identity.get(ws, (None, False))[1] or self.identity.get(ws, (None, False))[0] in near
            ]
        for ws in targets:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)
        if dead:
            logger.info("Pruned %d dead guardian WebSocket connection(s)", len(dead))


manager = GuardianConnectionManager()


@router.websocket("/guardians")
async def guardians_ws(websocket: WebSocket):
    # Guardians and staff. Token via ?token=... or a first auth message (see core/ws_auth.py).
    user_id = await authenticate_websocket(websocket, guardian_channel_roles())
    if user_id is None:
        return
    manager.add(websocket, user_id, is_staff_user(user_id))
    try:
        while True:
            await websocket.receive_text()  # keep alive
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(websocket)
