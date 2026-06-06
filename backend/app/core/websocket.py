import asyncio
from fastapi import WebSocket
from typing import Set
import logging

logger = logging.getLogger(__name__)

class ConnectionManager:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()
        self.loop = None

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info(f"WebSocket client connected. Active connections: {len(self.active_connections)}")
        if not self.loop:
            try:
                self.loop = asyncio.get_running_loop()
            except RuntimeError:
                pass

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        logger.info(f"WebSocket client disconnected. Active connections: {len(self.active_connections)}")

    async def broadcast_async(self, message: dict):
        disconnected = set()
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.warning(f"Error sending message to WebSocket client, disconnecting: {e}")
                disconnected.add(connection)
        for conn in disconnected:
            self.active_connections.discard(conn)

    def broadcast(self, message: dict):
        if not self.active_connections:
            return
        if self.loop:
            asyncio.run_coroutine_threadsafe(self.broadcast_async(message), self.loop)
        else:
            try:
                loop = asyncio.get_running_loop()
                asyncio.run_coroutine_threadsafe(self.broadcast_async(message), loop)
            except RuntimeError:
                logger.error("WebSocket broadcast failed: no event loop is running.")

manager = ConnectionManager()
