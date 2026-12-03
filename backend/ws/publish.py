import logging

from anyio import from_thread

logger = logging.getLogger("bachao.ws")


def publish(manager, message: dict) -> None:
    # Send a WebSocket broadcast from a normal (sync) endpoint, which runs in a worker thread.
    # A failed broadcast must never turn a saved incident into an error response.
    try:
        from_thread.run(manager.broadcast, message)
    except Exception:
        logger.exception("WebSocket broadcast failed")
