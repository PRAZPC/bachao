"""
API Metrics Middleware
Collects and tracks API usage metrics for monitoring and analytics
"""

import logging
import time
from collections import defaultdict
from typing import Callable, Dict, Optional
from datetime import datetime, timedelta
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

logger = logging.getLogger("bachao.metrics")


class APIMetrics:
    """
    Singleton class for storing API metrics
    """
    _instance = None
    
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance
    
    def _initialize(self):
        """Initialize metrics storage"""
        self.requests_total = 0
        self.requests_by_endpoint = defaultdict(int)
        self.requests_by_method = defaultdict(int)
        self.requests_by_status = defaultdict(int)
        self.response_times = defaultdict(list)
        self.errors_by_endpoint = defaultdict(int)
        self.start_time = datetime.now()
        
        # Time-windowed metrics (last hour)
        self.hourly_requests = []
        self.hourly_errors = []
    
    def record_request(
        self,
        endpoint: str,
        method: str,
        status_code: int,
        response_time: float,
        is_error: bool = False
    ):
        """Record a request metric"""
        now = datetime.now()
        
        # Update counters
        self.requests_total += 1
        self.requests_by_endpoint[endpoint] += 1
        self.requests_by_method[method] += 1
        self.requests_by_status[status_code] += 1
        
        # Record response time
        self.response_times[endpoint].append(response_time)
        # Keep only last 1000 response times per endpoint
        if len(self.response_times[endpoint]) > 1000:
            self.response_times[endpoint].pop(0)
        
        # Record errors
        if is_error:
            self.errors_by_endpoint[endpoint] += 1
        
        # Update hourly metrics
        self.hourly_requests.append(now)
        if is_error:
            self.hourly_errors.append(now)
        
        # Clean old hourly data (keep last hour only)
        cutoff = now - timedelta(hours=1)
        self.hourly_requests = [t for t in self.hourly_requests if t > cutoff]
        self.hourly_errors = [t for t in self.hourly_errors if t > cutoff]
    
    def get_endpoint_stats(self, endpoint: str) -> Dict:
        """Get statistics for a specific endpoint"""
        response_times = self.response_times.get(endpoint, [])
        
        if response_times:
            avg_time = sum(response_times) / len(response_times)
            min_time = min(response_times)
            max_time = max(response_times)
            
            # Calculate percentiles
            sorted_times = sorted(response_times)
            p50 = sorted_times[len(sorted_times) // 2]
            p95 = sorted_times[int(len(sorted_times) * 0.95)]
            p99 = sorted_times[int(len(sorted_times) * 0.99)]
        else:
            avg_time = min_time = max_time = p50 = p95 = p99 = 0
        
        return {
            "endpoint": endpoint,
            "total_requests": self.requests_by_endpoint.get(endpoint, 0),
            "total_errors": self.errors_by_endpoint.get(endpoint, 0),
            "error_rate": (
                self.errors_by_endpoint.get(endpoint, 0) / 
                self.requests_by_endpoint.get(endpoint, 1)
            ) * 100,
            "response_time": {
                "average": round(avg_time, 3),
                "min": round(min_time, 3),
                "max": round(max_time, 3),
                "p50": round(p50, 3),
                "p95": round(p95, 3),
                "p99": round(p99, 3)
            }
        }
    
    def get_overall_stats(self) -> Dict:
        """Get overall API statistics"""
        uptime = datetime.now() - self.start_time
        
        # Calculate overall error rate
        total_errors = sum(self.errors_by_endpoint.values())
        error_rate = (total_errors / max(self.requests_total, 1)) * 100
        
        # Calculate requests per minute
        requests_last_hour = len(self.hourly_requests)
        requests_per_minute = requests_last_hour / 60 if requests_last_hour > 0 else 0
        
        # Top endpoints by request count
        top_endpoints = sorted(
            self.requests_by_endpoint.items(),
            key=lambda x: x[1],
            reverse=True
        )[:10]
        
        return {
            "uptime_seconds": uptime.total_seconds(),
            "total_requests": self.requests_total,
            "total_errors": total_errors,
            "error_rate": round(error_rate, 2),
            "requests_per_minute": round(requests_per_minute, 2),
            "requests_last_hour": requests_last_hour,
            "errors_last_hour": len(self.hourly_errors),
            "requests_by_method": dict(self.requests_by_method),
            "requests_by_status": dict(self.requests_by_status),
            "top_endpoints": [
                {"endpoint": ep, "requests": count} 
                for ep, count in top_endpoints
            ]
        }


class APIMetricsMiddleware(BaseHTTPMiddleware):
    """
    Middleware for collecting API metrics
    """
    
    def __init__(
        self,
        app: ASGIApp,
        track_query_params: bool = False,
        exclude_paths: set = None
    ):
        """
        Args:
            app: The ASGI application
            track_query_params: Whether to include query params in endpoint tracking
            exclude_paths: Set of paths to exclude from metrics
        """
        super().__init__(app)
        self.metrics = APIMetrics()
        self.track_query_params = track_query_params
        self.exclude_paths = exclude_paths or {"/metrics", "/health", "/api/health"}
    
    def _normalize_endpoint(self, request: Request) -> str:
        """Normalize endpoint path for consistent tracking"""
        path = request.url.path
        
        # Include query params if configured
        if self.track_query_params and request.url.query:
            path += f"?{request.url.query}"
        
        return path
    
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Skip excluded paths
        if request.url.path in self.exclude_paths:
            return await call_next(request)
        
        # Record start time
        start_time = time.time()
        
        # Process the request
        try:
            response = await call_next(request)
            is_error = response.status_code >= 400
        except Exception as e:
            # Record error
            response_time = time.time() - start_time
            endpoint = self._normalize_endpoint(request)
            self.metrics.record_request(
                endpoint=endpoint,
                method=request.method,
                status_code=500,
                response_time=response_time,
                is_error=True
            )
            raise  # Re-raise the exception
        
        # Calculate response time
        response_time = time.time() - start_time
        
        # Record metrics
        endpoint = self._normalize_endpoint(request)
        self.metrics.record_request(
            endpoint=endpoint,
            method=request.method,
            status_code=response.status_code,
            response_time=response_time,
            is_error=is_error
        )
        
        # Add metrics headers
        response.headers["X-Response-Time"] = f"{response_time:.3f}"
        
        return response


# Utility function to get metrics
def get_metrics() -> APIMetrics:
    """Get the global metrics instance"""
    return APIMetrics()
