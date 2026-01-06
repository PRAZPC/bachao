/**
 * API Interceptors
 * Request and response interceptors for the API client
 */

import { ApiClient, ApiClientError } from './client';
import type { ApiError } from './types';
import NetInfo from '@react-native-community/netinfo';

// Types
export type RequestInterceptor = (config: RequestConfig) => Promise<RequestConfig>;
export type ResponseInterceptor = (response: any) => Promise<any>;
export type ErrorInterceptor = (error: ApiClientError) => Promise<any>;

export interface RequestConfig {
    endpoint: string;
    options: RequestInit;
    metadata?: Record<string, any>;
}

export interface InterceptorManager {
    request: RequestInterceptor[];
    response: ResponseInterceptor[];
    error: ErrorInterceptor[];
}

/**
 * Interceptor Registry
 * Manages all registered interceptors
 */
export class InterceptorRegistry {
    private static instance: InterceptorRegistry;
    private interceptors: InterceptorManager = {
        request: [],
        response: [],
        error: [],
    };

    private constructor() {}

    static getInstance(): InterceptorRegistry {
        if (!InterceptorRegistry.instance) {
            InterceptorRegistry.instance = new InterceptorRegistry();
        }
        return InterceptorRegistry.instance;
    }

    /**
     * Register a request interceptor
     */
    addRequestInterceptor(interceptor: RequestInterceptor): void {
        this.interceptors.request.push(interceptor);
    }

    /**
     * Register a response interceptor
     */
    addResponseInterceptor(interceptor: ResponseInterceptor): void {
        this.interceptors.response.push(interceptor);
    }

    /**
     * Register an error interceptor
     */
    addErrorInterceptor(interceptor: ErrorInterceptor): void {
        this.interceptors.error.push(interceptor);
    }

    /**
     * Execute all request interceptors
     */
    async executeRequestInterceptors(config: RequestConfig): Promise<RequestConfig> {
        let currentConfig = config;
        for (const interceptor of this.interceptors.request) {
            currentConfig = await interceptor(currentConfig);
        }
        return currentConfig;
    }

    /**
     * Execute all response interceptors
     */
    async executeResponseInterceptors(response: any): Promise<any> {
        let currentResponse = response;
        for (const interceptor of this.interceptors.response) {
            currentResponse = await interceptor(currentResponse);
        }
        return currentResponse;
    }

    /**
     * Execute all error interceptors
     */
    async executeErrorInterceptors(error: ApiClientError): Promise<any> {
        let currentError = error;
        for (const interceptor of this.interceptors.error) {
            try {
                return await interceptor(currentError);
            } catch (e) {
                currentError = e as ApiClientError;
            }
        }
        throw currentError;
    }

    /**
     * Clear all interceptors
     */
    clear(): void {
        this.interceptors = {
            request: [],
            response: [],
            error: [],
        };
    }
}

/**
 * Built-in Interceptors
 */

/**
 * Logging Interceptor
 * Logs all requests and responses for debugging
 */
export const loggingInterceptor = {
    request: async (config: RequestConfig): Promise<RequestConfig> => {
        console.log(`[API Request] ${config.options.method} ${config.endpoint}`, {
            headers: config.options.headers,
            body: config.options.body,
        });
        return config;
    },
    response: async (response: any): Promise<any> => {
        console.log('[API Response]', response);
        return response;
    },
    error: async (error: ApiClientError): Promise<any> => {
        console.error('[API Error]', {
            message: error.message,
            statusCode: error.statusCode,
            requestId: error.requestId,
            data: error.data,
        });
        throw error;
    },
};

/**
 * Timing Interceptor
 * Measures request/response time
 */
export const timingInterceptor = {
    request: async (config: RequestConfig): Promise<RequestConfig> => {
        config.metadata = {
            ...config.metadata,
            startTime: Date.now(),
        };
        return config;
    },
    response: async (response: any): Promise<any> => {
        // Response timing is handled by backend X-Process-Time header
        return response;
    },
};

/**
 * Token Refresh Interceptor
 * Automatically refreshes expired tokens
 */
export const tokenRefreshInterceptor = {
    error: async (error: ApiClientError): Promise<any> => {
        // If unauthorized and we have a refresh token, try to refresh
        if (error.isUnauthorized) {
            try {
                // TODO: Implement token refresh logic
                // const newToken = await refreshToken();
                // await ApiClient.setToken(newToken);
                // Retry the original request
                console.log('[Token Refresh] Token expired, need to refresh');
            } catch (refreshError) {
                console.error('[Token Refresh] Failed to refresh token', refreshError);
            }
        }
        throw error;
    },
};

/**
 * Rate Limit Interceptor
 * Handles rate limit errors (429) with retry
 */
export const rateLimitInterceptor = {
    error: async (error: ApiClientError): Promise<any> => {
        if (error.isRateLimited) {
            const retryAfter = error.data?.retry_after || 60;
            console.warn(`[Rate Limit] Rate limited. Retry after ${retryAfter}s`);
            
            // You could implement auto-retry with delay here
            // await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
            // return retryRequest(originalConfig);
        }
        throw error;
    },
};

/**
 * Network Status Interceptor
 * Checks network connectivity before making requests
 */
export const networkStatusInterceptor = {
    request: async (config: RequestConfig): Promise<RequestConfig> => {
        const netInfo = await NetInfo.fetch();
        
        if (!netInfo.isConnected) {
            console.warn('[Network] No internet connection');
            // Queue the request for later if offline queue is enabled
            throw new Error('No internet connection');
        }
        
        config.metadata = {
            ...config.metadata,
            networkType: netInfo.type,
            isConnected: netInfo.isConnected,
        };
        
        return config;
    },
};

/**
 * API Version Interceptor
 * Adds API version header to all requests
 */
export const apiVersionInterceptor = {
    request: async (config: RequestConfig): Promise<RequestConfig> => {
        const headers = config.options.headers as Record<string, string> || {};
        headers['X-API-Version'] = '1'; // Default to version 1
        
        config.options.headers = headers;
        return config;
    },
};

/**
 * Metrics Collection Interceptor
 * Collects client-side metrics for analytics
 */
export class MetricsInterceptor {
    private metrics: Map<string, any[]> = new Map();

    request = async (config: RequestConfig): Promise<RequestConfig> => {
        config.metadata = {
            ...config.metadata,
            metricsId: `${Date.now()}-${Math.random()}`,
            requestTime: Date.now(),
        };
        return config;
    };

    response = async (response: any): Promise<any> => {
        // Record successful response metrics
        // Could send to analytics service
        return response;
    };

    error = async (error: ApiClientError): Promise<any> => {
        // Record error metrics
        const metric = {
            timestamp: Date.now(),
            statusCode: error.statusCode,
            message: error.message,
            requestId: error.requestId,
        };
        
        const endpoint = 'error'; // You'd want to extract actual endpoint
        if (!this.metrics.has(endpoint)) {
            this.metrics.set(endpoint, []);
        }
        this.metrics.get(endpoint)!.push(metric);
        
        throw error;
    };

    getMetrics(): Map<string, any[]> {
        return this.metrics;
    }

    clearMetrics(): void {
        this.metrics.clear();
    }
}

/**
 * Default Interceptor Setup
 * Registers commonly used interceptors
 */
export function setupDefaultInterceptors(): void {
    const registry = InterceptorRegistry.getInstance();
    
    // Register interceptors in order
    registry.addRequestInterceptor(apiVersionInterceptor.request);
    registry.addRequestInterceptor(networkStatusInterceptor.request);
    
    // Only enable logging in development
    if (__DEV__) {
        registry.addRequestInterceptor(loggingInterceptor.request);
        registry.addResponseInterceptor(loggingInterceptor.response);
        registry.addErrorInterceptor(loggingInterceptor.error);
    }
    
    // Token refresh
    registry.addErrorInterceptor(tokenRefreshInterceptor.error);
    
    // Rate limiting
    registry.addErrorInterceptor(rateLimitInterceptor.error);
}

export default InterceptorRegistry;
