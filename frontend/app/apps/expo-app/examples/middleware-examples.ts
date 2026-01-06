/**
 * Middleware Examples
 * Real-world examples of using the API middleware system
 */

import {
    ApiClient,
    setupDefaultInterceptors,
    queueSOSRequest,
    cacheFirst,
    networkFirst,
    createIncidentWebSocket,
    retryWithBackoff,
    CircuitBreaker,
    OfflineQueueManager,
    CacheManager,
    WebSocketState,
    RequestPriority,
    RetryStrategy,
} from '../app/services/api';

// WebSocket message type
interface WebSocketMessage {
    type: string;
    data: any;
    timestamp?: number;
}

// ==================== Setup ====================

/**
 * Initialize middleware on app startup
 */
export function initializeMiddleware() {
    // Setup default interceptors
    setupDefaultInterceptors();

    console.log('[App] Middleware initialized');
}

// ==================== SOS Requests ====================

/**
 * Example: Create SOS request with offline support
 */
export async function createSOSWithOfflineSupport(data: any) {
    const offlineQueue = OfflineQueueManager.getInstance();

    try {
        // Try to send immediately
        const response = await ApiClient.post('/sos', data);
        console.log('[SOS] Created successfully:', response);
        return response;
    } catch (error) {
        // If offline or failed, queue it
        console.log('[SOS] Failed, adding to offline queue');
        const requestId = await queueSOSRequest('/api/sos', data);

        return {
            queued: true,
            requestId,
            message: 'SOS request queued for when connection is restored',
        };
    }
}

/**
 * Example: Monitor SOS queue status
 */
export function monitorSOSQueue(callback: (queueSize: number) => void) {
    const offlineQueue = OfflineQueueManager.getInstance();

    // Subscribe to queue changes
    const unsubscribe = offlineQueue.subscribe(() => {
        const size = offlineQueue.getQueueSize();
        callback(size);
    });

    // Return cleanup function
    return unsubscribe;
}

// ==================== Caching ====================

/**
 * Example: Fetch guardian list with caching
 */
export async function fetchGuardians() {
    // Use cache-first strategy: return cached if available, else fetch
    return await cacheFirst(
        '/api/guardians',
        () => ApiClient.get('/guardians'),
        5 * 60 * 1000 // Cache for 5 minutes
    );
}

/**
 * Example: Fetch user profile with network-first strategy
 */
export async function fetchUserProfile() {
    // Always try network first, use cache as fallback
    return await networkFirst(
        '/api/users/me',
        () => ApiClient.get('/users/me'),
        10 * 60 * 1000 // Cache for 10 minutes
    );
}

/**
 * Example: Invalidate cache when data changes
 */
export function invalidateGuardianCache() {
    const cache = CacheManager.getInstance();

    // Invalidate specific endpoint
    cache.invalidate('/api/guardians');

    // Or invalidate all guardian-related endpoints
    cache.invalidatePattern(/\/api\/guardians/);
}

// ==================== WebSocket ====================

/**
 * Example: Connect to incident WebSocket
 */
export function connectToIncidentStream(token: string, onIncident: (incident: any) => void) {
    const ws = createIncidentWebSocket(token);

    // Listen to connection state
    ws.onStateChange((state: WebSocketState) => {
        console.log('[WebSocket] State changed:', state);

        if (state === WebSocketState.CONNECTED) {
            // Subscribe to incidents
            ws.send({ type: 'subscribe', data: { channel: 'incidents' } });
        }
    });

    // Listen to messages
    ws.onMessage((message: WebSocketMessage) => {
        if (message.type === 'incident_created') {
            onIncident(message.data);
        }
    });

    // Listen to errors
    ws.onError((error: Event) => {
        console.error('[WebSocket] Error:', error);
    });

    // Connect
    ws.connect();

    // Return cleanup function
    return () => {
        ws.disconnect();
        ws.destroy();
    };
}

// ==================== Retry & Circuit Breaker ====================

/**
 * Example: Create incident with retry
 */
export async function createIncidentWithRetry(data: any) {
    return await retryWithBackoff(
        () => ApiClient.post('/dispatch/incidents', data),
        {
            maxRetries: 5,
            strategy: RetryStrategy.EXPONENTIAL,
            baseDelay: 1000,
            maxDelay: 30000,
            jitter: true,
        }
    );
}

/**
 * Example: Using circuit breaker for external service
 */
export class GuardianServiceWithCircuitBreaker {
    private circuitBreaker: CircuitBreaker;

    constructor() {
        this.circuitBreaker = new CircuitBreaker({
            failureThreshold: 5,
            successThreshold: 2,
            timeout: 60000,
            monitoringPeriod: 120000,
        });
    }

    async fetchNearbyGuardians(location: any) {
        try {
            return await this.circuitBreaker.execute(async () => {
                const response = await ApiClient.get('/guardians', {
                    lat: location.latitude,
                    lon: location.longitude,
                    radius: 5000,
                });
                return response;
            });
        } catch (error: any) {
            if (error.message === 'Circuit breaker is OPEN') {
                // Service is down, show cached data or error message
                console.error('[Circuit Breaker] Service unavailable');

                // Try to return cached data
                const cache = CacheManager.getInstance();
                const cached = cache.get('/api/guardians');
                if (cached) {
                    console.log('[Circuit Breaker] Returning cached data');
                    return cached;
                }

                throw new Error('Guardian service is temporarily unavailable');
            }
            throw error;
        }
    }

    getCircuitState() {
        return this.circuitBreaker.getState();
    }
}

// ==================== Custom Interceptor ====================

/**
 * Example: Add custom authentication interceptor
 */
export function addCustomAuthInterceptor() {
    const { InterceptorRegistry } = require('../services/api');
    const registry = InterceptorRegistry.getInstance();

    registry.addRequestInterceptor(async (config: any) => {
        // Add custom auth header
        const customToken = await getCustomAuthToken();

        if (customToken) {
            const headers = config.options.headers as Record<string, string> || {};
            headers['X-Custom-Auth'] = customToken;
            config.options.headers = headers;
        }

        return config;
    });
}

async function getCustomAuthToken(): Promise<string | null> {
    // Your custom auth logic
    return null;
}

// ==================== Monitoring ====================

/**
 * Example: Monitor cache statistics
 */
export function monitorCachePerformance() {
    const cache = CacheManager.getInstance();
    const stats = cache.getStats();

    console.log('[Cache] Statistics:', {
        hits: stats.hits,
        misses: stats.misses,
        hitRate: `${stats.hitRate}%`,
        size: stats.size,
    });

    return stats;
}

/**
 * Example: Monitor offline queue
 */
export function monitorOfflineQueue() {
    const queue = OfflineQueueManager.getInstance();
    const queuedRequests = queue.getQueue();

    console.log('[Offline Queue] Status:', {
        size: queuedRequests.length,
        requests: queuedRequests.map(req => ({
            endpoint: req.endpoint,
            method: req.method,
            priority: req.priority,
            retryCount: req.retryCount,
            age: Date.now() - req.timestamp,
        })),
    });

    return queuedRequests;
}

// ==================== Complete Example ====================

/**
 * Complete example: Emergency SOS flow with all middleware
 */
export async function emergencySOSFlow() {
    // 1. Initialize middleware
    initializeMiddleware();

    // 2. Create SOS request
    const sosData = {
        emergency_type: 'medical',
        location: {
            latitude: 27.7172,
            longitude: 85.3240,
        },
        description: 'Medical emergency - heart attack',
        priority: 'critical',
    };

    console.log('[Emergency] Creating SOS request...');

    try {
        // 3. Send SOS (will auto-queue if offline)
        const response: any = await createSOSWithOfflineSupport(sosData);

        if (response.queued) {
            console.log('[Emergency] SOS queued:', response.requestId);

            // 4. Monitor queue
            const unsubscribe = monitorSOSQueue((queueSize) => {
                console.log(`[Emergency] Queue size: ${queueSize}`);

                if (queueSize === 0) {
                    console.log('[Emergency] All requests sent!');
                    unsubscribe();
                }
            });
        } else {
            console.log('[Emergency] SOS sent successfully:', response as any);
        }

        // 5. Connect to real-time updates
        const token = await ApiClient.getToken();
        if (token) {
            const cleanup = connectToIncidentStream(token, (incident) => {
                console.log('[Emergency] New incident update:', incident);
            });

            // Cleanup after 5 minutes
            setTimeout(cleanup, 5 * 60 * 1000);
        }

    } catch (error) {
        console.error('[Emergency] Failed to create SOS:', error);
    }
}

export default {
    initializeMiddleware,
    createSOSWithOfflineSupport,
    fetchGuardians,
    fetchUserProfile,
    connectToIncidentStream,
    createIncidentWithRetry,
    GuardianServiceWithCircuitBreaker,
    monitorCachePerformance,
    monitorOfflineQueue,
    emergencySOSFlow,
};
