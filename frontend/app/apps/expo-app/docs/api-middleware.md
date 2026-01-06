# API Middleware System

## Overview

The Bachao API middleware system provides a comprehensive, production-ready layer for connecting the React Native frontend with the FastAPI backend. It handles authentication, error management, offline capabilities, real-time communication, caching, and performance optimization.

## Architecture

```mermaid
graph TD
    A[Mobile App] --> B[API Client]
    B --> C[Request Interceptors]
    C --> D{Network Available?}
    D -->|Yes| E[Retry Middleware]
    D -->|No| F[Offline Queue]
    E --> G[Cache Middleware]
    G --> H{Cache Hit?}
    H -->|Yes| I[Return Cached]
    H -->|No| J[Backend API]
    J --> K[Response Interceptors]
    K --> L[Update Cache]
    L --> M[Return Response]
    F --> N[Queue for Later]
    N --> O[Wait for Connection]
    O --> E
```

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

## Frontend Middleware

### Request/Response Interceptors

Intercept and modify requests and responses:

```typescript
import { InterceptorRegistry, setupDefaultInterceptors } from '@/services/api';

// Setup default interceptors
setupDefaultInterceptors();

// Add custom interceptor
const registry = InterceptorRegistry.getInstance();
registry.addRequestInterceptor(async (config) => {
    // Modify request
    config.options.headers['Custom-Header'] = 'value';
    return config;
});
```

### Offline Queue

Automatically queues requests when offline:

```typescript
import { OfflineQueueManager, queueSOSRequest, RequestPriority } from '@/services/api';

// Queue a request
const manager = OfflineQueueManager.getInstance();
await manager.addToQueue('/api/sos', 'POST', data, RequestPriority.CRITICAL);

// Or use helper for SOS
await queueSOSRequest('/api/sos', data);

// Monitor queue
manager.subscribe(() => {
    console.log(`Queue size: ${manager.getQueueSize()}`);
});
```

### Cache Middleware

Cache API responses with multiple strategies:

```typescript
import { CacheManager, cacheFirst, networkFirst } from '@/services/api';

// Cache-first strategy
const data = await cacheFirst('/api/guardians', 
    () => ApiClient.get('/guardians'),
    5 * 60 * 1000 // 5 minutes TTL
);

// Network-first with fallback
const profile = await networkFirst('/api/users/me',
    () => ApiClient.get('/users/me')
);

// Manual cache management
const cache = CacheManager.getInstance();
cache.invalidatePattern(/^\/api\/sos/); // Invalidate all SOS endpoints
```

### WebSocket Middleware

Manage WebSocket connections with auto-reconnection:

```typescript
import { createIncidentWebSocket, WebSocketState } from '@/services/api';

const ws = createIncidentWebSocket(token);

// Connect
ws.connect();

// Listen to messages
ws.onMessage((message) => {
    console.log('Received:', message);
});

// Listen to state changes
ws.onStateChange((state) => {
    if (state === WebSocketState.CONNECTED) {
        console.log('Connected!');
    }
});

// Send message
ws.send({ type: 'subscribe', data: { channel: 'incidents' } });
```

### Retry Middleware

Advanced retry with circuit breaker:

```typescript
import { retryWithBackoff, CircuitBreaker, RetryStrategy } from '@/services/api';

// Retry with exponential backoff
const response = await retryWithBackoff(
    () => ApiClient.get('/api/guardians'),
    {
        maxRetries: 5,
        strategy: RetryStrategy.EXPONENTIAL,
        jitter: true
    }
);

// Circuit breaker
const breaker = new CircuitBreaker({
    failureThreshold: 5,
    timeout: 60000
});

try {
    const result = await breaker.execute(() => ApiClient.post('/api/sos', data));
} catch (error) {
    if (error.message === 'Circuit breaker is OPEN') {
        // Service is down, show error
    }
}
```

---

## Middleware Monitoring

The middleware system is actively monitored by the `MonitoringService` to ensure reliability and performance.

### Architecture

```mermaid
graph LR
    A[Monitoring Service] --> B[Offline Queue]
    A --> C[Cache Manager]
    A --> D[WebSocket State]
    A --> E[Network State]
    
    B -->|Size Updates| A
    C -->|Hit Rate| A
    D -->|Connection Status| A
    
    A -->|Critical Events| F[Alert Service]
    F -->|Notifications| G[User Device]
    F -->|Banner| H[In-App UI]
```

### Monitored Metrics

1.  **Queue Health**: Monitors offline queue size. Alerts if requests pile up without network.
2.  **Cache Performance**: Tracks hit/miss rates to ensure caching strategy effectiveness.
3.  **WebSocket Stability**: Tracks connection state and reconnection attempts.
4.  **Circuit Breaker Status**: Monitors service availability and failure thresholds.

### Integration

To access monitoring data or configure alerts, refer to the [Monitoring Setup Guide](monitoring-setup.md).

```typescript
import MonitoringService from '@/services/monitoring.service';

// Check component health
const health = await MonitoringService.getInstance().getSystemHealth();
console.log(health.components.offlineQueue.status); // 'healthy' | 'warning' | 'critical'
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

### Middleware Configuration

Edit [middleware.config.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/config/middleware.config.ts) for fine-grained control:

```typescript
import { MIDDLEWARE_CONFIG } from '@/config/middleware.config';

// Enable/disable features
MIDDLEWARE_CONFIG.cache.enabled = false;
MIDDLEWARE_CONFIG.retry.maxRetries = 5;
```

---

## Usage Examples

### Making an SOS Request with Full Middleware Support

```typescript
import { ApiClient, queueSOSRequest, cacheFirst } from '@/services/api';

// Normal request (uses all middleware automatically)
const response = await ApiClient.post('/sos', {
    emergency_type: 'medical',
    location: { latitude: 27.7, longitude: 85.3 },
    description: 'Medical emergency'
});

// If offline, queue automatically
if (!navigator.onLine) {
    await queueSOSRequest('/api/sos', data);
}
```

### Fetching Guardian List with Cache

```typescript
import { cacheFirst, ApiClient } from '@/services/api';

const guardians = await cacheFirst(
    '/api/guardians',
    () => ApiClient.get('/guardians'),
    5 * 60 * 1000 // Cache for 5 minutes
);
```

### Real-time Incident Updates

```typescript
import { createIncidentWebSocket } from '@/services/api';

const ws = createIncidentWebSocket(token);

ws.onMessage((message) => {
    if (message.type === 'incident_created') {
        // Update UI with new incident
        updateIncidentList(message.data);
    }
});

ws.connect();
```

---

## Best Practices

1. **Use SOS Priority**: Always use `RequestPriority.CRITICAL` for emergency requests
2. **Cache Appropriately**: Don't cache sensitive or real-time data
3. **Handle Offline State**: Show appropriate UI when queue is building up
4. **Monitor Circuit Breaker**: Show service status based on circuit state
5. **Cleanup WebSockets**: Always disconnect when component unmounts

---

## Troubleshooting

### Requests Not Being Queued

Check that offline queue is enabled:
```typescript
import { MIDDLEWARE_CONFIG } from '@/config/middleware.config';
console.log(MIDDLEWARE_CONFIG.offlineQueue.enabled);
```

### Cache Not Working

Verify cache configuration and TTL:
```typescript
import { CacheManager } from '@/services/api';
const cache = CacheManager.getInstance();
console.log(cache.getStats());
```

### WebSocket Not Reconnecting

Check reconnection attempts:
```typescript
const ws = createIncidentWebSocket(token);
ws.onStateChange((state) => console.log('State:', state));
```

---

## API Reference

For detailed API documentation, see individual middleware files:

- [interceptors.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/services/api/interceptors.ts)
- [offline-queue.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/services/api/offline-queue.ts)
- [cache.middleware.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/services/api/cache.middleware.ts)
- [websocket.middleware.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/services/api/websocket.middleware.ts)
- [retry.middleware.ts](file:///c:/Users/Admin/Documents/bachao/frontend/app/apps/expo-app/app/services/api/retry.middleware.ts)
