"""
Middleware package for Bachao Emergency Backend
Provides cross-cutting concerns like logging, rate limiting, error handling, etc.
"""

from .logging import LoggingMiddleware
from .request_id import RequestIDMiddleware
from .rate_limiter import RateLimiterMiddleware
from .error_handler import ErrorHandlerMiddleware
from .timing import TimingMiddleware
from .auth_wrapper import AuthWrapperMiddleware
from .api_versioning import APIVersioningMiddleware, APIVersionContext
from .request_validation import RequestValidationMiddleware
from .compression import CompressionMiddleware
from .api_metrics import APIMetricsMiddleware, get_metrics

__all__ = [
    "LoggingMiddleware",
    "RequestIDMiddleware",
    "RateLimiterMiddleware",
    "ErrorHandlerMiddleware",
    "TimingMiddleware",
    "AuthWrapperMiddleware",
    "APIVersioningMiddleware",
    "APIVersionContext",
    "RequestValidationMiddleware",
    "CompressionMiddleware",
    "APIMetricsMiddleware",
    "get_metrics",
]

