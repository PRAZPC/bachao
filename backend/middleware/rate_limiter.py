"""
Rate Limiter Middleware
Implements rate limiting to protect against abuse and DDoS attacks.
Uses a sliding window algorithm with in-memory storage.
"""

import time
from collections import defaultdict
from typing import Callable, Dict, Tuple
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp


class RateLimiterMiddleware(BaseHTTPMiddleware):
    """
    Middleware to implement rate limiting based on client IP address.
    Uses sliding window algorithm to track request counts.
    """
    
    def __init__(
        self,
        app: ASGIApp,
        requests_per_minute: int = 60,
        requests_per_hour: int = 1000,
        sms_requests_per_minute: int = 600,
        sms_requests_per_hour: int = 10000
    ):
        """
        Args:
            app: The ASGI application
            requests_per_minute: Maximum requests allowed per minute (default: 60)
            requests_per_hour: Maximum requests allowed per hour (default: 1000)
            sms_requests_per_minute: Own limit for the SMS gateway route (default: 600)
            sms_requests_per_hour: Own limit for the SMS gateway route (default: 10000)
        """
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self.requests_per_hour = requests_per_hour
        self.sms_requests_per_minute = sms_requests_per_minute
        self.sms_requests_per_hour = sms_requests_per_hour
        
        # Storage: {ip: [(timestamp, count)]}
        self.request_history: Dict[str, list] = defaultdict(list)
    
    def _clean_old_requests(self, ip: str, current_time: float):
        """Remove requests older than 1 hour"""
        cutoff_time = current_time - 3600  # 1 hour
        self.request_history[ip] = [
            (ts, count) for ts, count in self.request_history[ip]
            if ts > cutoff_time
        ]
    
    def _get_request_counts(self, ip: str, current_time: float) -> Tuple[int, int]:
        """
        Get request counts for the last minute and hour.
        Returns: (requests_in_last_minute, requests_in_last_hour)
        """
        minute_cutoff = current_time - 60
        hour_cutoff = current_time - 3600
        
        requests_in_minute = sum(
            count for ts, count in self.request_history[ip]
            if ts > minute_cutoff
        )
        requests_in_hour = sum(
            count for ts, count in self.request_history[ip]
            if ts > hour_cutoff
        )
        
        return requests_in_minute, requests_in_hour
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Get client IP
        client_ip = request.client.host if request.client else "unknown"

        # Skip rate limiting for health checks
        if request.url.path == "/health" or request.url.path == "/api/health":
            return await call_next(request)

        # The SMS gateway phone can send many texts in a mass event. Its route has its own,
        # higher limit and its own counters, so it is not throttled with ordinary traffic.
        # The route still checks the shared secret itself.
        is_sms = request.url.path.rstrip("/").endswith("/sms/ingress")
        per_minute = self.sms_requests_per_minute if is_sms else self.requests_per_minute
        per_hour = self.sms_requests_per_hour if is_sms else self.requests_per_hour
        client_key = f"sms|{client_ip}" if is_sms else client_ip

        current_time = time.time()

        # Clean old requests
        self._clean_old_requests(client_key, current_time)

        # Get current counts
        minute_count, hour_count = self._get_request_counts(client_key, current_time)

        # Check rate limits
        if minute_count >= per_minute:
            return JSONResponse(
                status_code=429,
                content={
                    "error": "Rate limit exceeded",
                    "message": f"Too many requests. Maximum {per_minute} requests per minute allowed.",
                    "retry_after": 60
                },
                headers={
                    "X-RateLimit-Limit-Minute": str(per_minute),
                    "X-RateLimit-Remaining-Minute": "0",
                    "Retry-After": "60"
                }
            )

        if hour_count >= per_hour:
            return JSONResponse(
                status_code=429,
                content={
                    "error": "Rate limit exceeded",
                    "message": f"Too many requests. Maximum {per_hour} requests per hour allowed.",
                    "retry_after": 3600
                },
                headers={
                    "X-RateLimit-Limit-Hour": str(per_hour),
                    "X-RateLimit-Remaining-Hour": "0",
                    "Retry-After": "3600"
                }
            )

        # Add request to history
        self.request_history[client_key].append((current_time, 1))

        # Process the request
        response = await call_next(request)

        # Add rate limit headers
        response.headers["X-RateLimit-Limit-Minute"] = str(per_minute)
        response.headers["X-RateLimit-Remaining-Minute"] = str(per_minute - minute_count - 1)
        response.headers["X-RateLimit-Limit-Hour"] = str(per_hour)
        response.headers["X-RateLimit-Remaining-Hour"] = str(per_hour - hour_count - 1)

        return response
