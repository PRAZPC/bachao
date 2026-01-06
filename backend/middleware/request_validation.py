"""
Request Validation Middleware
Validates incoming requests for security and data integrity
"""

import logging
import json
import re
from typing import Callable, Optional, Set
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("bachao.validation")

# Security patterns
SQL_INJECTION_PATTERN = re.compile(
    r"(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE)\b)|"
    r"(--)|(/\*)|(\*/)|(\bOR\b.*=.*)|(\bAND\b.*=.*)",
    re.IGNORECASE
)

XSS_PATTERN = re.compile(
    r"<script|javascript:|onerror=|onload=|onclick=|<iframe",
    re.IGNORECASE
)


class RequestValidationMiddleware(BaseHTTPMiddleware):
    """
    Middleware for request validation and security checks
    """
    
    def __init__(
        self,
        app: ASGIApp,
        max_request_size: int = 10 * 1024 * 1024,  # 10MB default
        validate_content_type: bool = True,
        check_sql_injection: bool = True,
        check_xss: bool = True,
        allowed_content_types: Set[str] = None
    ):
        """
        Args:
            app: The ASGI application
            max_request_size: Maximum request body size in bytes
            validate_content_type: Whether to validate Content-Type header
            check_sql_injection: Whether to check for SQL injection attempts
            check_xss: Whether to check for XSS attacks
            allowed_content_types: Set of allowed content types
        """
        super().__init__(app)
        self.max_request_size = max_request_size
        self.validate_content_type = validate_content_type
        self.check_sql_injection = check_sql_injection
        self.check_xss = check_xss
        self.allowed_content_types = allowed_content_types or {
            "application/json",
            "application/x-www-form-urlencoded",
            "multipart/form-data",
            "text/plain"
        }
        
        # Methods that require Content-Type validation
        self.methods_requiring_content_type = {"POST", "PUT", "PATCH"}
    
    def _validate_content_type(self, request: Request) -> Optional[dict]:
        """Validate Content-Type header"""
        if request.method not in self.methods_requiring_content_type:
            return None
        
        content_type = request.headers.get("content-type", "").split(";")[0].strip()
        
        # Skip validation for empty bodies
        content_length = request.headers.get("content-length", "0")
        if content_length == "0":
            return None
        
        if not content_type:
            return {
                "error": "Missing Content-Type",
                "message": "Content-Type header is required for this request method."
            }
        
        # Check if content type is allowed
        is_allowed = any(
            allowed in content_type 
            for allowed in self.allowed_content_types
        )
        
        if not is_allowed:
            return {
                "error": "Invalid Content-Type",
                "message": f"Content-Type '{content_type}' is not supported.",
                "allowed_types": list(self.allowed_content_types)
            }
        
        return None
    
    def _check_request_size(self, request: Request) -> Optional[dict]:
        """Check request body size"""
        content_length = request.headers.get("content-length")
        
        if content_length:
            size = int(content_length)
            if size > self.max_request_size:
                max_mb = self.max_request_size / (1024 * 1024)
                return {
                    "error": "Request Too Large",
                    "message": f"Request body exceeds maximum allowed size of {max_mb:.1f}MB."
                }
        
        return None
    
    def _check_sql_injection(self, data: str) -> bool:
        """Check for SQL injection patterns"""
        if not self.check_sql_injection:
            return False
        
        return bool(SQL_INJECTION_PATTERN.search(data))
    
    def _check_xss_attack(self, data: str) -> bool:
        """Check for XSS attack patterns"""
        if not self.check_xss:
            return False
        
        return bool(XSS_PATTERN.search(data))
    
    def _validate_json_data(self, data: dict, path: str = "") -> Optional[dict]:
        """Recursively validate JSON data for security threats"""
        if isinstance(data, dict):
            for key, value in data.items():
                current_path = f"{path}.{key}" if path else key
                
                # Check key for security threats
                if isinstance(key, str):
                    if self._check_sql_injection(key):
                        return {
                            "error": "Security Threat Detected",
                            "message": f"Potential SQL injection detected in field: {current_path}"
                        }
                    if self._check_xss_attack(key):
                        return {
                            "error": "Security Threat Detected",
                            "message": f"Potential XSS attack detected in field: {current_path}"
                        }
                
                # Recursively check value
                if isinstance(value, (dict, list)):
                    result = self._validate_json_data(value, current_path)
                    if result:
                        return result
                elif isinstance(value, str):
                    if self._check_sql_injection(value):
                        return {
                            "error": "Security Threat Detected",
                            "message": f"Potential SQL injection detected in field: {current_path}"
                        }
                    if self._check_xss_attack(value):
                        return {
                            "error": "Security Threat Detected",
                            "message": f"Potential XSS attack detected in field: {current_path}"
                        }
        
        elif isinstance(data, list):
            for i, item in enumerate(data):
                current_path = f"{path}[{i}]"
                result = self._validate_json_data(item, current_path)
                if result:
                    return result
        
        return None
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip validation for health checks and static files
        if request.url.path in ["/health", "/api/health"] or \
           request.url.path.startswith("/uploads/") or \
           request.url.path.startswith("/static/"):
            return await call_next(request)
        
        # Validate Content-Type
        if self.validate_content_type:
            error = self._validate_content_type(request)
            if error:
                logger.warning(f"Content-Type validation failed: {error['message']}")
                return JSONResponse(status_code=400, content=error)
        
        # Check request size
        error = self._check_request_size(request)
        if error:
            logger.warning(f"Request size validation failed: {error['message']}")
            return JSONResponse(status_code=413, content=error)
        
        # Validate JSON body for security threats (for JSON requests)
        content_type = request.headers.get("content-type", "").split(";")[0].strip()
        if content_type == "application/json" and request.method in self.methods_requiring_content_type:
            try:
                # Read and parse body
                body = await request.body()
                if body:
                    try:
                        data = json.loads(body)
                        error = self._validate_json_data(data)
                        if error:
                            logger.error(f"Security validation failed: {error['message']}")
                            return JSONResponse(status_code=400, content=error)
                    except json.JSONDecodeError:
                        return JSONResponse(
                            status_code=400,
                            content={
                                "error": "Invalid JSON",
                                "message": "Request body contains malformed JSON."
                            }
                        )
                
                # Store body for route handlers to access
                # Need to recreate request with body
                from starlette.requests import Request as StarletteRequest
                
                async def receive():
                    return {"type": "http.request", "body": body}
                
                request = StarletteRequest(request.scope, receive)
                
            except Exception as e:
                logger.error(f"Error validating request body: {str(e)}")
        
        # Process the request
        response = await call_next(request)
        
        return response
