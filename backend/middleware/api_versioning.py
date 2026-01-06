"""
API Versioning Middleware
Provides flexible API versioning support with header-based and path-based routing
"""

import logging
import re
from typing import Callable, Dict, Optional, Set
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("bachao.versioning")


class APIVersioningMiddleware(BaseHTTPMiddleware):
    """
    Middleware for API versioning with multiple strategies:
    - Header-based: X-API-Version header
    - Path-based: /api/v{version}/endpoint
    - Query parameter: ?api_version=2
    """
    
    def __init__(
        self,
        app: ASGIApp,
        default_version: str = "1",
        supported_versions: Set[str] = None,
        deprecated_versions: Set[str] = None,
        version_header: str = "X-API-Version"
    ):
        """
        Args:
            app: The ASGI application
            default_version: Default API version to use
            supported_versions: Set of supported API versions
            deprecated_versions: Set of deprecated versions (still supported but warned)
            version_header: Header name for version detection
        """
        super().__init__(app)
        self.default_version = default_version
        self.supported_versions = supported_versions or {"1"}
        self.deprecated_versions = deprecated_versions or set()
        self.version_header = version_header
        
        # Path-based version pattern: /api/v{version}/
        self.path_version_pattern = re.compile(r'/api/v(\d+)/')
    
    def _extract_version_from_path(self, path: str) -> Optional[str]:
        """Extract version from URL path"""
        match = self.path_version_pattern.search(path)
        if match:
            return match.group(1)
        return None
    
    def _extract_version(self, request: Request) -> str:
        """Extract API version from request using multiple strategies"""
        # 1. Try header-based versioning
        header_version = request.headers.get(self.version_header)
        if header_version:
            return header_version
        
        # 2. Try path-based versioning
        path_version = self._extract_version_from_path(request.url.path)
        if path_version:
            return path_version
        
        # 3. Try query parameter versioning
        query_version = request.query_params.get("api_version")
        if query_version:
            return query_version
        
        # 4. Fall back to default version
        return self.default_version
    
    def _is_version_supported(self, version: str) -> bool:
        """Check if version is supported"""
        return version in self.supported_versions
    
    def _is_version_deprecated(self, version: str) -> bool:
        """Check if version is deprecated"""
        return version in self.deprecated_versions
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Extract version from request
        version = self._extract_version(request)
        
        # Check if version is supported
        if not self._is_version_supported(version):
            logger.warning(f"Unsupported API version requested: {version}")
            return JSONResponse(
                status_code=400,
                content={
                    "error": "Unsupported API Version",
                    "message": f"API version '{version}' is not supported.",
                    "supported_versions": list(self.supported_versions),
                    "default_version": self.default_version
                }
            )
        
        # Store version in request state for handlers to access
        request.state.api_version = version
        
        # Process the request
        response = await call_next(request)
        
        # Add version info to response headers
        response.headers["X-API-Version"] = version
        
        # Add deprecation warning if applicable
        if self._is_version_deprecated(version):
            response.headers["X-API-Deprecated"] = "true"
            response.headers["X-API-Deprecation-Message"] = (
                f"API version {version} is deprecated. "
                f"Please upgrade to version {self.default_version}."
            )
            logger.warning(
                f"Deprecated API version {version} used for {request.url.path}"
            )
        
        return response


class APIVersionContext:
    """
    Utility class for accessing API version in route handlers
    """
    
    @staticmethod
    def get_version(request: Request) -> str:
        """Get API version from request state"""
        return getattr(request.state, "api_version", "1")
    
    @staticmethod
    def is_version(request: Request, version: str) -> bool:
        """Check if request is for specific version"""
        return APIVersionContext.get_version(request) == version
    
    @staticmethod
    def min_version(request: Request, min_ver: str) -> bool:
        """Check if request version is at least min_ver"""
        current = int(APIVersionContext.get_version(request))
        minimum = int(min_ver)
        return current >= minimum
