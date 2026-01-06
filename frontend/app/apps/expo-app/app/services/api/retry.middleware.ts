/**
 * Retry Middleware
 * Advanced retry strategies with circuit breaker pattern
 */

import { ApiClientError } from './client';

export interface RetryConfig {
    maxRetries: number;
    strategy: RetryStrategy;
    baseDelay: number; // milliseconds
    maxDelay: number; // milliseconds
    jitter: boolean;
    retryableErrors: number[]; // HTTP status codes to retry
    timeout?: number;
}

export enum RetryStrategy {
    EXPONENTIAL = 'exponential',
    LINEAR = 'linear',
    FIXED = 'fixed',
}

export interface RetryContext {
    attempt: number;
    maxAttempts: number;
    lastError?: ApiClientError;
    delayMs: number;
}

/**
 * Calculate retry delay based on strategy
 */
export function calculateRetryDelay(
    attempt: number,
    config: RetryConfig
): number {
    let delay: number;

    switch (config.strategy) {
        case RetryStrategy.EXPONENTIAL:
            // 2^attempt * baseDelay
            delay = Math.pow(2, attempt) * config.baseDelay;
            break;

        case RetryStrategy.LINEAR:
            // attempt * baseDelay
            delay = attempt * config.baseDelay;
            break;

        case RetryStrategy.FIXED:
        default:
            delay = config.baseDelay;
            break;
    }

    // Apply jitter (randomness) to prevent thundering herd
    if (config.jitter) {
        const jitterAmount = delay * 0.1; // 10% jitter
        delay += Math.random() * jitterAmount - jitterAmount / 2;
    }

    // Cap at maximum delay
    return Math.min(delay, config.maxDelay);
}

/**
 * Check if error is retryable
 */
export function isRetryableError(error: ApiClientError, config: RetryConfig): boolean {
    // Check if status code is in retryable list
    if (config.retryableErrors.includes(error.statusCode)) {
        return true;
    }

    // Network errors are retryable
    if (error.statusCode === 0) {
        return true;
    }

    return false;
}

/**
 * Retry with exponential backoff
 */
export async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    config: Partial<RetryConfig> = {}
): Promise<T> {
    const defaultConfig: RetryConfig = {
        maxRetries: 3,
        strategy: RetryStrategy.EXPONENTIAL,
        baseDelay: 1000,
        maxDelay: 30000,
        jitter: true,
        retryableErrors: [408, 429, 500, 502, 503, 504],
    };

    const retryConfig = { ...defaultConfig, ...config };

    let lastError: ApiClientError | undefined;

    for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error as ApiClientError;

            // Don't retry on last attempt
            if (attempt === retryConfig.maxRetries) {
                break;
            }

            // Check if error is retryable
            if (!isRetryableError(lastError, retryConfig)) {
                throw error;
            }

            // Calculate delay
            const delay = calculateRetryDelay(attempt, retryConfig);

            console.log(
                `[Retry] Attempt ${attempt + 1}/${retryConfig.maxRetries} failed. ` +
                `Retrying in ${delay}ms... Error: ${lastError.message}`
            );

            // Wait before retry
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;
}

/**
 * Circuit Breaker States
 */
export enum CircuitState {
    CLOSED = 'closed', // Normal operation
    OPEN = 'open', // Too many failures, reject requests
    HALF_OPEN = 'half-open', // Testing if service recovered
}

/**
 * Circuit Breaker configuration
 */
export interface CircuitBreakerConfig {
    failureThreshold: number; // Number of failures to open circuit
    successThreshold: number; // Number of successes to close circuit
    timeout: number; // Time to wait before trying again (ms)
    monitoringPeriod: number; // Time window for counting failures (ms)
}

/**
 * Circuit Breaker Pattern
 * Prevents repeated attempts to a failing service
 */
export class CircuitBreaker {
    private state: CircuitState = CircuitState.CLOSED;
    private failures: number[] = [];
    private successes = 0;
    private nextAttemptTime = 0;
    private config: CircuitBreakerConfig;

    constructor(config: Partial<CircuitBreakerConfig> = {}) {
        this.config = {
            failureThreshold: config.failureThreshold || 5,
            successThreshold: config.successThreshold || 2,
            timeout: config.timeout || 60000,
            monitoringPeriod: config.monitoringPeriod || 120000,
        };
    }

    /**
     * Execute function through circuit breaker
     */
    async execute<T>(fn: () => Promise<T>): Promise<T> {
        // Check circuit state
        if (this.state === CircuitState.OPEN) {
            if (Date.now() < this.nextAttemptTime) {
                throw new Error('Circuit breaker is OPEN');
            }
            // Try half-open
            this.state = CircuitState.HALF_OPEN;
            console.log('[Circuit Breaker] State: HALF_OPEN');
        }

        try {
            const result = await fn();
            this.onSuccess();
            return result;
        } catch (error) {
            this.onFailure();
            throw error;
        }
    }

    /**
     * Handle successful execution
     */
    private onSuccess(): void {
        this.failures = [];

        if (this.state === CircuitState.HALF_OPEN) {
            this.successes++;

            if (this.successes >= this.config.successThreshold) {
                this.state = CircuitState.CLOSED;
                this.successes = 0;
                console.log('[Circuit Breaker] State: CLOSED');
            }
        }
    }

    /**
     * Handle failed execution
     */
    private onFailure(): void {
        const now = Date.now();
        this.failures.push(now);
        this.successes = 0;

        // Remove old failures outside monitoring period
        this.failures = this.failures.filter(
            time => now - time < this.config.monitoringPeriod
        );

        // Check if we should open circuit
        if (this.failures.length >= this.config.failureThreshold) {
            this.state = CircuitState.OPEN;
            this.nextAttemptTime = now + this.config.timeout;
            console.log(
                `[Circuit Breaker] State: OPEN (${this.failures.length} failures). ` +
                `Will retry after ${this.config.timeout}ms`
            );
        }
    }

    /**
     * Get current state
     */
    getState(): CircuitState {
        return this.state;
    }

    /**
     * Reset circuit breaker
     */
    reset(): void {
        this.state = CircuitState.CLOSED;
        this.failures = [];
        this.successes = 0;
        this.nextAttemptTime = 0;
        console.log('[Circuit Breaker] Reset to CLOSED');
    }
}

/**
 * Idempotency Key Generator
 * Generates unique keys for idempotent requests
 */
export class IdempotencyKeyGenerator {
    private static counter = 0;

    /**
     * Generate idempotency key
     */
    static generate(endpoint: string, data?: any): string {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(7);
        const counter = this.counter++;

        // Include data hash if provided
        let dataHash = '';
        if (data) {
            dataHash = `-${this.hashCode(JSON.stringify(data))}`;
        }

        return `${endpoint}-${timestamp}-${counter}-${random}${dataHash}`;
    }

    /**
     * Simple hash function
     */
    private static hashCode(str: string): number {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }
}

/**
 * Retry policy per endpoint
 */
export class RetryPolicyManager {
    private policies: Map<string, RetryConfig> = new Map();
    private defaultPolicy: RetryConfig = {
        maxRetries: 3,
        strategy: RetryStrategy.EXPONENTIAL,
        baseDelay: 1000,
        maxDelay: 30000,
        jitter: true,
        retryableErrors: [408, 429, 500, 502, 503, 504],
    };

    /**
     * Set retry policy for endpoint
     */
    setPolicy(endpoint: string, config: Partial<RetryConfig>): void {
        this.policies.set(endpoint, { ...this.defaultPolicy, ...config });
    }

    /**
     * Get retry policy for endpoint
     */
    getPolicy(endpoint: string): RetryConfig {
        // Check for exact match
        if (this.policies.has(endpoint)) {
            return this.policies.get(endpoint)!;
        }

        // Check for pattern match
        for (const [pattern, config] of this.policies.entries()) {
            if (endpoint.includes(pattern)) {
                return config;
            }
        }

        return this.defaultPolicy;
    }

    /**
     * Set default policy
     */
    setDefaultPolicy(config: Partial<RetryConfig>): void {
        this.defaultPolicy = { ...this.defaultPolicy, ...config };
    }
}

export default {
    retryWithBackoff,
    calculateRetryDelay,
    isRetryableError,
    CircuitBreaker,
    IdempotencyKeyGenerator,
    RetryPolicyManager,
};
