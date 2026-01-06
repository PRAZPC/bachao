"""
Metrics API Endpoint
Provides API metrics collected by the APIMetricsMiddleware
"""

from fastapi import APIRouter
from middleware import get_metrics

router = APIRouter()


@router.get("/metrics")
def get_api_metrics():
    """
    Get overall API metrics
    """
    metrics = get_metrics()
    return metrics.get_overall_stats()


@router.get("/metrics/endpoint/{endpoint:path}")
def get_endpoint_metrics(endpoint: str):
    """
    Get metrics for a specific endpoint
    """
    metrics = get_metrics()
    return metrics.get_endpoint_stats(f"/{endpoint}")


@router.get("/metrics/summary")
def get_metrics_summary():
    """
    Get public metrics summary
    """
    metrics = get_metrics()
    overall = metrics.get_overall_stats()
    
    return {
        "total_requests": overall["total_requests"],
        "requests_per_minute": overall["requests_per_minute"],
        "uptime_seconds": overall["uptime_seconds"],
        "status": "healthy" if overall["error_rate"] < 5 else "degraded"
    }
