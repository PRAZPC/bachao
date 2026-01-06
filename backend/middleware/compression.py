"""
Response Compression Middleware
Compresses HTTP responses to reduce bandwidth usage
"""

import gzip
import logging
from typing import Callable, Set
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp
from starlette.datastructures import Headers, MutableHeaders

logger = logging.getLogger("bachao.compression")


class CompressionMiddleware(BaseHTTPMiddleware):
    """
    Middleware for response compression using gzip
    """
    
    def __init__(
        self,
        app: ASGIApp,
        minimum_size: int = 1024,  # Only compress responses larger than 1KB
        compression_level: int = 6,  # Gzip compression level (1-9)
        compressible_types: Set[str] = None
    ):
        """
        Args:
            app: The ASGI application
            minimum_size: Minimum response size in bytes to compress
            compression_level: Gzip compression level (1=fastest, 9=best compression)
            compressible_types: Set of Content-Types to compress
        """
        super().__init__(app)
        self.minimum_size = minimum_size
        self.compression_level = compression_level
        self.compressible_types = compressible_types or {
            "application/json",
            "application/javascript",
            "text/html",
            "text/css",
            "text/plain",
            "text/xml",
            "application/xml",
            "application/x-javascript"
        }
    
    def _should_compress(self, request: Request, response: Response) -> bool:
        """Determine if response should be compressed"""
        # Check if client accepts gzip
        accept_encoding = request.headers.get("accept-encoding", "")
        if "gzip" not in accept_encoding.lower():
            return False
        
        # Check if already compressed
        if response.headers.get("content-encoding"):
            return False
        
        # Check content type
        content_type = response.headers.get("content-type", "").split(";")[0].strip()
        is_compressible = any(
            comp_type in content_type 
            for comp_type in self.compressible_types
        )
        if not is_compressible:
            return False
        
        # Check response size
        content_length = response.headers.get("content-length")
        if content_length and int(content_length) < self.minimum_size:
            return False
        
        return True
    
    def _compress_response(self, body: bytes) -> bytes:
        """Compress response body using gzip"""
        return gzip.compress(body, compresslevel=self.compression_level)
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Process the request
        response = await call_next(request)
        
        # Skip compression for certain paths
        if request.url.path.startswith("/ws/"):  # Don't compress WebSockets
            return response
        
        # Check if we should compress
        if not self._should_compress(request, response):
            return response
        
        # Get response body
        try:
            response_body = b""
            async for chunk in response.body_iterator:
                response_body += chunk
            
            # Check actual size
            if len(response_body) < self.minimum_size:
                # Recreate response without compression
                return Response(
                    content=response_body,
                    status_code=response.status_code,
                    headers=dict(response.headers),
                    media_type=response.media_type
                )
            
            # Compress the body
            compressed_body = self._compress_response(response_body)
            
            # Calculate compression ratio
            original_size = len(response_body)
            compressed_size = len(compressed_body)
            compression_ratio = (1 - compressed_size / original_size) * 100
            
            logger.debug(
                f"Compressed response: {original_size} -> {compressed_size} bytes "
                f"({compression_ratio:.1f}% reduction)"
            )
            
            # Create new response with compressed body
            headers = MutableHeaders(response.headers)
            headers["content-encoding"] = "gzip"
            headers["content-length"] = str(compressed_size)
            headers["X-Compression-Ratio"] = f"{compression_ratio:.1f}"
            
            return Response(
                content=compressed_body,
                status_code=response.status_code,
                headers=dict(headers),
                media_type=response.media_type
            )
            
        except Exception as e:
            logger.error(f"Error compressing response: {str(e)}")
            # Return original response on error
            return response
