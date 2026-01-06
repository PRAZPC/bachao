/**
 * Middleware Configuration
 * Centralized configuration for all API middleware
 */

export interface MiddlewareConfig {
    // Interceptors
    interceptors: {
        enabled: boolean;
        logging: boolean;
        timing: boolean;
        tokenRefresh: boolean;
        rateLimit: boolean;
        networkStatus: boolean;
        apiVersion: boolean;
        metrics: boolean;
    };

    // Offline Queue
    offlineQueue: {
        enabled: boolean;
        persist: boolean;
        maxQueueSize: number;
        prioritizeSOS: boolean;
    };

    // Cache
    cache: {
        enabled: boolean;
        defaultTTL: number; // milliseconds
        persist: boolean;
        maxSize: number;
        strategies: {
            default: 'cache-first' | 'network-first' | 'stale-while-revalidate';
        };
    };

    // Retry
    retry: {
        enabled: boolean;
        maxRetries: number;
        baseDelay: number;
        maxDelay: number;
        strategy: 'exponential' | 'linear' | 'fixed';
        jitter: boolean;
        retryableErrors: number[];
    };

    // Circuit Breaker
    circuitBreaker: {
        enabled: boolean;
        failureThreshold: number;
        successThreshold: number;
        timeout: number;
        monitoringPeriod: number;
    };

    // WebSocket
    websocket: {
        enabled: boolean;
        reconnectInterval: number;
        maxReconnectAttempts: number;
        heartbeatInterval: number;
    };
}

/**
 * Development configuration
 */
const developmentConfig: MiddlewareConfig = {
    interceptors: {
        enabled: true,
        logging: true, // Enable logging in development
        timing: true,
        tokenRefresh: true,
        rateLimit: true,
        networkStatus: true,
        apiVersion: true,
        metrics: true,
    },
    offlineQueue: {
        enabled: true,
        persist: true,
        maxQueueSize: 100,
        prioritizeSOS: true,
    },
    cache: {
        enabled: true,
        defaultTTL: 5 * 60 * 1000, // 5 minutes
        persist: false, // Don't persist in development
        maxSize: 100,
        strategies: {
            default: 'network-first', // Always fresh data in dev
        },
    },
    retry: {
        enabled: true,
        maxRetries: 3,
        baseDelay: 1000,
        maxDelay: 10000,
        strategy: 'exponential',
        jitter: true,
        retryableErrors: [408, 429, 500, 502, 503, 504],
    },
    circuitBreaker: {
        enabled: false, // Disabled in development
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 30000,
        monitoringPeriod: 120000,
    },
    websocket: {
        enabled: true,
        reconnectInterval: 5000,
        maxReconnectAttempts: 10,
        heartbeatInterval: 30000,
    },
};

/**
 * Production configuration
 */
const productionConfig: MiddlewareConfig = {
    interceptors: {
        enabled: true,
        logging: false, // Disable verbose logging in production
        timing: false,
        tokenRefresh: true,
        rateLimit: true,
        networkStatus: true,
        apiVersion: true,
        metrics: true,
    },
    offlineQueue: {
        enabled: true,
        persist: true,
        maxQueueSize: 200,
        prioritizeSOS: true,
    },
    cache: {
        enabled: true,
        defaultTTL: 10 * 60 * 1000, // 10 minutes
        persist: true, // Persist cache in production
        maxSize: 200,
        strategies: {
            default: 'cache-first', // Optimize for speed
        },
    },
    retry: {
        enabled: true,
        maxRetries: 5,
        baseDelay: 1000,
        maxDelay: 30000,
        strategy: 'exponential',
        jitter: true,
        retryableErrors: [408, 429, 500, 502, 503, 504],
    },
    circuitBreaker: {
        enabled: true,
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 60000,
        monitoringPeriod: 120000,
    },
    websocket: {
        enabled: true,
        reconnectInterval: 5000,
        maxReconnectAttempts: 20,
        heartbeatInterval: 30000,
    },
};

/**
 * Get middleware configuration based on environment
 */
export function getMiddlewareConfig(): MiddlewareConfig {
    return __DEV__ ? developmentConfig : productionConfig;
}

/**
 * Endpoint-specific configurations
 */
export const EndpointConfig = {
    // SOS endpoints - critical, high priority
    sos: {
        cache: { enabled: false }, // Never cache SOS requests
        retry: { maxRetries: 5, strategy: 'exponential' as const },
        offlineQueue: { priority: 3 }, // Highest priority
    },

    // Health check - fast, no retry needed
    health: {
        cache: { enabled: true, ttl: 30000 },
        retry: { enabled: false },
    },

    // Guardian list - cacheable
    guardians: {
        cache: { enabled: true, ttl: 5 * 60 * 1000 },
        retry: { maxRetries: 3 },
    },

    // User profile - cacheable
    profile: {
        cache: { enabled: true, ttl: 10 * 60 * 1000 },
        retry: { maxRetries: 3 },
    },

    // Dashboard stats - short cache
    dashboard: {
        cache: { enabled: true, ttl: 1 * 60 * 1000 },
        retry: { maxRetries: 2 },
    },
};

export const MIDDLEWARE_CONFIG = getMiddlewareConfig();

export default MIDDLEWARE_CONFIG;
