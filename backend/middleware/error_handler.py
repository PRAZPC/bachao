"""
Error Handler Middleware
Centralized error handling for consistent error responses across the API.
"""

import logging
import traceback
from typing import Callable
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("bachao.errors")


class ErrorHandlerMiddleware(BaseHTTPMiddleware):
    """
    Middleware to catch and handle all unhandled exceptions.
    Returns consistent JSON error responses and logs errors.
    """
    
    def __init__(self, app: ASGIApp, debug: bool = False):
        """
        Args:
            app: The ASGI application
            debug: If True, includes detailed error information in responses
        """
        super().__init__(app)
        self.debug = debug
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        try:
            # Process the request
            response = await call_next(request)
            return response
            
        except Exception as exc:
            # Get request ID for tracking
            request_id = getattr(request.state, "request_id", "unknown")
            
            # Log the error with full traceback
            error_trace = traceback.format_exc()
            logger.error(
                f"[{request_id}] Unhandled exception in {request.method} {request.url.path}:\n{error_trace}"
            )
            
            # Prepare error response
            error_detail = {
                "error": "Internal Server Error",
                "message": "An unexpected error occurred while processing your request.",
                "request_id": request_id
            }
            
            # Include detailed error info in debug mode
            if self.debug:
                error_detail["debug"] = {
                    "type": type(exc).__name__,
                    "detail": str(exc),
                    "traceback": error_trace.split("\n")
                }
            
            return JSONResponse(
                status_code=500,
                content=error_detail
            )
