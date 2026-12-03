import logging
from typing import List

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from core.ws_auth import authenticate_websocket, guardian_channel_roles

logger = logging.getLogger("bachao.ws")

router = APIRouter()


class GuardianConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def add(self, websocket: WebSocket):
        # Called only after the client has been authenticated.
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        try:
            self.active_connections.remove(websocket)
        except ValueError:
            pass  # already removed, for example pruned after a failed send

    async def broadcast(self, message: dict):
        dead = []
        for ws in list(self.active_connections):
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
    if await authenticate_websocket(websocket, guardian_channel_roles()) is None:
        return
    manager.add(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep alive
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(websocket)
