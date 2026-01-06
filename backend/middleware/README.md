# Bachao Backend Middleware System

This directory contains middleware components that provide cross-cutting concerns for the Bachao Emergency Backend API.

## Overview

Middleware in FastAPI processes requests before they reach route handlers and can modify responses before they're sent to clients. Our middleware stack provides:

- 🔍 **Request Logging** - comprehensive request/response logging
- 🆔 **Request Tracking** - unique IDs for request correlation
- ⏱️ **Performance Monitoring** - request timing and slow request detection
- 🛡️ **Rate Limiting** - protection against API abuse
- ⚠️ **Error Handling** - centralized exception management
- 🔐 **Authentication** - optional global auth enforcement

## Middleware Components

### RequestIDMiddleware

Adds a unique UUID to each request for tracking and debugging.

**Features:**
- Generates UUID for each request
- Adds `X-Request-ID` header to responses
- Stores ID in `request.state.request_id` for use in handlers
- Accepts existing request IDs from client headers

**Usage:**
```python
app.add_middleware(RequestIDMiddleware)
```

**Response Headers:**
```
X-Request-ID: 550e8400-e29b-41d4-a716-446655440000
```

---

### TimingMiddleware

Measures request processing time and identifies performance issues.

**Features:**
- Measures total request processing time
- Adds `X-Process-Time` header to responses
- Logs warnings for slow requests (configurable threshold)

**Configuration:**
```python
# Default: 1.0 second threshold
app.add_middleware(TimingMiddleware, slow_request_threshold=1.0)

# Custom threshold
app.add_middleware(TimingMiddleware, slow_request_threshold=0.5)
```

**Response Headers:**
```
X-Process-Time: 0.1234
```

---

### LoggingMiddleware

Logs all HTTP requests with comprehensive details.

**Features:**
- Logs method, path, status code, duration
- Includes client IP and request ID
- Different log levels based on response status:
  - `INFO` for 2xx-3xx responses
  - `WARNING` for 4xx responses
  - `ERROR` for 5xx responses

**Log Format:**
```
2026-01-06 20:25:00 - bachao.requests - INFO - [550e8400-e29b-41d4-a716-446655440000] GET /api/health - Status: 200 - IP: 127.0.0.1 - Duration: 0.0123s
```

---

### RateLimiterMiddleware

Protects the API from abuse with configurable rate limits.

**Features:**
- Per-IP rate limiting
- Sliding window algorithm
- Dual limits: per-minute and per-hour
- Returns HTTP 429 when limits exceeded
- Adds rate limit headers to all responses
- Skips health check endpoints

**Configuration:**
```python
# Default: 60 req/min, 1000 req/hour
app.add_middleware(RateLimiterMiddleware)

# Custom limits
app.add_middleware(
    RateLimiterMiddleware,
    requests_per_minute=100,
    requests_per_hour=5000
)
```

**Response Headers:**
```
X-RateLimit-Limit-Minute: 60
X-RateLimit-Remaining-Minute: 45
X-RateLimit-Limit-Hour: 1000
X-RateLimit-Remaining-Hour: 823
```

**Rate Limit Response (429):**
```json
{
  "error": "Rate limit exceeded",
  "message": "Too many requests. Maximum 60 requests per minute allowed.",
  "retry_after": 60
}
```

> **Note:** Current implementation uses in-memory storage. For production with multiple servers, consider upgrading to Redis-backed storage.

---

### ErrorHandlerMiddleware

Centralized exception handling for consistent error responses.

**Features:**
- Catches all unhandled exceptions
- Returns consistent JSON error responses
- Logs errors with full stack traces
- Includes request ID for debugging
- Debug mode shows detailed error information

**Configuration:**
```python
# Production mode (sanitized errors)
app.add_middleware(ErrorHandlerMiddleware, debug=False)

# Development mode (detailed errors)
app.add_middleware(ErrorHandlerMiddleware, debug=True)
```

**Error Response:**
```json
{
  "error": "Internal Server Error",
  "message": "An unexpected error occurred while processing your request.",
  "request_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Debug Mode Response:**
```json
{
  "error": "Internal Server Error",
  "message": "An unexpected error occurred while processing your request.",
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "debug": {
    "type": "ValueError",
    "detail": "Invalid user ID format",
    "traceback": ["...", "..."]
  }
}
```

---

### AuthWrapperMiddleware

Optional middleware for global authentication enforcement.

**Features:**
- JWT token validation at middleware level
- Configurable public paths (no auth required)
- Adds user info to request state
- Returns consistent 401 responses

**Configuration:**
```python
# Disabled by default (authentication via dependency injection)
app.add_middleware(AuthWrapperMiddleware, enabled=False)

# Enable with custom public paths
app.add_middleware(
    AuthWrapperMiddleware,
    enabled=True,
    public_paths={"/", "/health", "/api/health", "/docs", "/api/users/register"}
)
```

> **Recommendation:** Keep this middleware disabled and use FastAPI's dependency injection (`Depends(get_current_user)`) for route-level authentication. This provides more flexibility and better separation of concerns.

## Middleware Execution Order

Middleware in FastAPI executes in **reverse order** of registration. The last middleware added executes first.

**Current Registration Order in `main.py`:**
```python
app.add_middleware(ErrorHandlerMiddleware)      # 6. Last - catches all errors
app.add_middleware(CORSMiddleware)               # 5. CORS handling
app.add_middleware(RateLimiterMiddleware)        # 4. Rate limiting
app.add_middleware(LoggingMiddleware)            # 3. Logging
app.add_middleware(TimingMiddleware)             # 2. Timing
app.add_middleware(RequestIDMiddleware)          # 1. First - generates request ID
```

**Actual Execution Flow:**
```
Request → RequestID → Timing → Logging → RateLimit → CORS → ErrorHandler → Route → Response
```

This order ensures:
1. Request ID is generated first for all other middleware
2. Timing captures total processing time
3. Logging has access to request ID and timing
4. Rate limiting happens before expensive operations
5. Error handler catches errors from all middleware
6. CORS headers are added to all responses (including errors)

## Testing the Middleware

### Test with curl

```bash
# Health check
curl -v http://localhost:8000/api/health

# Check response headers
curl -I http://localhost:8000/api/health

# Test rate limiting (send many requests quickly)
for i in {1..70}; do curl http://localhost:8000/api/health; done
```

### Test with HTTPie

```bash
# Health check with headers
http GET http://localhost:8000/api/health

# Custom request ID
http GET http://localhost:8000/api/health X-Request-ID:my-custom-id
```

### Test with the existing test_main.http file

Open `test_main.http` in your IDE and execute the requests to see middleware in action.

## Accessing Middleware Data in Routes

### Request ID

```python
from fastapi import Request

@app.get("/example")
def example_route(request: Request):
    request_id = request.state.request_id
    return {"request_id": request_id}
```

### User Info (if AuthWrapperMiddleware is enabled)

```python
from fastapi import Request

@app.get("/profile")
def get_profile(request: Request):
    user_id = getattr(request.state, "user_id", None)
    is_authenticated = getattr(request.state, "authenticated", False)
    return {"user_id": user_id, "authenticated": is_authenticated}
```

## Customization

All middleware components can be customized:

1. **Modify existing middleware** - Edit files in `middleware/` directory
2. **Add new middleware** - Create new file and import in `__init__.py`
3. **Change order** - Adjust registration order in `main.py`
4. **Configure parameters** - Update middleware initialization in `main.py`

## Production Considerations

### Rate Limiting
- Current implementation uses in-memory storage
- For distributed systems, implement Redis-backed storage
- Consider different rate limits for authenticated vs. anonymous users

### Logging
- Configure log rotation to prevent disk space issues
- Send logs to centralized logging system (e.g., ELK stack)
- Add structured logging for better parsing

### Error Handling
- Always use `debug=False` in production
- Monitor error rates and set up alerts
- Integrate with error tracking services (e.g., Sentry)

### Performance
- Monitor middleware overhead with timing headers
- Optimize slow middleware if needed
- Consider caching for frequently accessed data

## Troubleshooting

### Middleware not executing
- Check registration order in `main.py`
- Ensure middleware is imported correctly
- Check for syntax errors in middleware files

### Import errors
- Verify all middleware files are in `backend/middleware/` directory
- Check `__init__.py` exports all middleware classes
- Ensure dependencies are installed (`python-jose`, etc.)

### Rate limiting too aggressive
- Adjust `requests_per_minute` and `requests_per_hour` parameters
- Add paths to skip list in `RateLimiterMiddleware`
- Consider per-user rate limiting instead of per-IP

## Future Enhancements

- Redis-backed rate limiting for distributed systems
- Prometheus metrics integration
- Request/response compression middleware
- API versioning middleware
- Request validation middleware
- Caching middleware
