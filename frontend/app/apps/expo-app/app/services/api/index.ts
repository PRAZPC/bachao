/**
 * API Services Barrel Export
 * Central export for all API services
 */

export { ApiClient, ApiClientError } from './client';
export { AuthService } from './auth.service';
export { SOSService } from './sos.service';
export { GuardiansService } from './guardians.service';
export { SMSService } from './sms.service';
export { UserService } from './user.service';

// Middleware exports
export { default as InterceptorRegistry, setupDefaultInterceptors } from './interceptors';
export { default as OfflineQueueManager, queueRequest, queueSOSRequest, RequestPriority } from './offline-queue';
export { default as CacheManager, cacheFirst, networkFirst, staleWhileRevalidate, CacheStrategy } from './cache.middleware';
export { default as WebSocketManager, createIncidentWebSocket, createGuardianWebSocket, WebSocketState } from './websocket.middleware';
export { retryWithBackoff, CircuitBreaker, IdempotencyKeyGenerator, RetryPolicyManager, RetryStrategy } from './retry.middleware';

export * from './types';

// Re-export API config for convenience
export { API_CONFIG, API_ENDPOINTS } from '../../config/api.config';
export { MIDDLEWARE_CONFIG } from '../../config/middleware.config';

