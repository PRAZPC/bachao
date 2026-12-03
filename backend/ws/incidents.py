import logging
from typing import List

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from core.ws_auth import authenticate_websocket, staff_roles

logger = logging.getLogger("bachao.ws")

router = APIRouter()


class ConnectionManager:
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
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                dead.append(connection)
        for connection in dead:
            self.disconnect(connection)
        if dead:
            logger.info("Pruned %d dead incident WebSocket connection(s)", len(dead))


manager = ConnectionManager()


@router.websocket("/incidents")
async def incidents_ws(websocket: WebSocket):
    # Staff only. Token via ?token=... or a first auth message (see core/ws_auth.py).
    if await authenticate_websocket(websocket, staff_roles()) is None:
        return
    manager.add(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep alive
    except WebSocketDisconnect:
        pass
    finally:
        manager.disconnect(websocket)
