"""
Timing Middleware
Measures request processing time and adds it to response headers.
Also logs warnings for slow requests.
"""

import time
import logging
from typing import Callable
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("bachao.timing")


class TimingMiddleware(BaseHTTPMiddleware):
    """
    Middleware to measure and report request processing time.
    Adds X-Process-Time header to responses and logs slow requests.
    """
    
    def __init__(self, app: ASGIApp, slow_request_threshold: float = 1.0):
        """
        Args:
            app: The ASGI application
            slow_request_threshold: Threshold in seconds for logging slow requests (default: 1.0s)
        """
        super().__init__(app)
        self.slow_request_threshold = slow_request_threshold
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Record start time
        start_time = time.time()
        
        # Process the request
        response = await call_next(request)
        
        # Calculate processing time
        process_time = time.time() - start_time
        
        # Add timing header to response
        response.headers["X-Process-Time"] = f"{process_time:.4f}"
        
        # Log slow requests
        if process_time > self.slow_request_threshold:
            request_id = getattr(request.state, "request_id", "N/A")
            logger.warning(
                f"[{request_id}] Slow request detected: {request.method} {request.url.path} "
                f"took {process_time:.4f}s (threshold: {self.slow_request_threshold}s)"
            )
        
        return response
