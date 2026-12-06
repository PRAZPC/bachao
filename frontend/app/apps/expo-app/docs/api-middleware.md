# API Middleware System

## Overview

This guide covers the middleware of the FastAPI backend (code in `backend/middleware/`).
Which of these middlewares `backend/app/main.py` actually enables, and whether the example
settings below match it, was not re-checked when this guide was trimmed.

The frontend middleware layer (interceptors, offline queue, cache and retry) was removed
from the app, so its sections were removed from this guide.

## Backend Middleware

### API Versioning

Supports multiple API versioning strategies:

```python
# In main.py
from middleware import APIVersioningMiddleware

app.add_middleware(
    APIVersioningMiddleware,
    default_version="1",
    supported_versions={"1", "2"},
    deprecated_versions={"1"}
)
```

**Usage:**
- Header-based: `X-API-Version: 1`
- Path-based: `/api/v2/endpoint`
- Query param: `?api_version=1`

### Request Validation

Validates and sanitizes incoming requests:

```python
from middleware import RequestValidationMiddleware

app.add_middleware(
    RequestValidationMiddleware,
    max_request_size=10 * 1024 * 1024,  # 10MB
    check_sql_injection=True,
    check_xss=True
)
```

### Response Compression

Compresses responses using gzip:

```python
from middleware import CompressionMiddleware

app.add_middleware(
    CompressionMiddleware,
    minimum_size=1024,  # 1KB
    compression_level=6
)
```

### API Metrics

Collects endpoint usage statistics:

```python
from middleware import APIMetricsMiddleware, get_metrics

app.add_middleware(APIMetricsMiddleware)

# Access metrics
@app.get("/metrics")
def metrics():
    return get_metrics().get_overall_stats()
```

---

## Configuration

### Environment Variables

```env
# Backend URL
EXPO_PUBLIC_API_URL=http://localhost:8000

# WebSocket URL
EXPO_PUBLIC_WS_URL=ws://localhost:8000

# API Prefix
EXPO_PUBLIC_API_PREFIX=/api
```
