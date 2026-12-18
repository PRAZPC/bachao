"""
Authentication Wrapper Middleware
Optional middleware for enhanced authentication handling at the middleware level.
Note: Most authentication should still be handled via dependency injection in routes.
This middleware is for scenarios requiring global auth checks.
"""

import logging
from typing import Callable, Optional, Set
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp
import jwt
from jwt import InvalidTokenError
from core.config import settings

logger = logging.getLogger("bachao.auth")


class AuthWrapperMiddleware(BaseHTTPMiddleware):
    """
    Middleware for optional authentication validation.
    Can be configured to allow specific public endpoints while requiring auth for others.
    """
    
    def __init__(
        self,
        app: ASGIApp,
        public_paths: Optional[Set[str]] = None,
        enabled: bool = False
    ):
        """
        Args:
            app: The ASGI application
            public_paths: Set of paths that don't require authentication
            enabled: Whether to enable this middleware (default: False for compatibility)
        """
        super().__init__(app)
        self.enabled = enabled
        self.public_paths = public_paths or {
            "/",
            "/health",
            "/api/health",
            "/docs",
            "/redoc",
            "/openapi.json"
        }
    
    def _is_public_path(self, path: str) -> bool:
        """Check if the path is public"""
        # Exact match
        if path in self.public_paths:
            return True
        
        # Check if it's a static file or docs
        if path.startswith("/uploads/") or path.startswith("/static/"):
            return True
        
        return False
    
    def _extract_token(self, request: Request) -> Optional[str]:
        """Extract JWT token from Authorization header"""
        auth_header = request.headers.get("Authorization")
        if not auth_header:
            return None
        
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            return None
        
        return parts[1]
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip if middleware is disabled
        if not self.enabled:
            return await call_next(request)
        
        # Skip authentication for public paths
        if self._is_public_path(request.url.path):
            return await call_next(request)
        
        # Extract token
        token = self._extract_token(request)
        
        if not token:
            return JSONResponse(
                status_code=401,
                content={
                    "error": "Unauthorized",
                    "message": "Authentication required. Please provide a valid token."
                }
            )
        
        try:
            # Verify token
            payload = jwt.decode(
                token,
                settings.SECRET_KEY,
                algorithms=[settings.ALGORITHM]
            )
            user_id = payload.get("sub")
            
            if not user_id:
                raise ValueError("Invalid token payload")
            
            # Store user info in request state
            request.state.user_id = int(user_id)
            request.state.authenticated = True
            
            # Process the request
            response = await call_next(request)
            return response
            
        except InvalidTokenError as e:
            logger.warning(f"JWT validation failed: {str(e)}")
            return JSONResponse(
                status_code=401,
                content={
                    "error": "Unauthorized",
                    "message": "Invalid or expired token."
                }
            )
        except Exception as e:
            logger.error(f"Authentication error: {str(e)}")
            return JSONResponse(
                status_code=401,
                content={
                    "error": "Unauthorized",
                    "message": "Authentication failed."
                }
            )
