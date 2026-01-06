/**
 * Cache Middleware
 * Provides in-memory caching for API responses with TTL and invalidation
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_STORAGE_KEY = 'bachao_api_cache';

export interface CacheEntry<T = any> {
    data: T;
    timestamp: number;
    ttl: number; // Time to live in milliseconds
    etag?: string;
    lastModified?: string;
}

export interface CacheOptions {
    ttl?: number; // Time to live in milliseconds
    persist?: boolean; // Whether to persist to AsyncStorage
    key?: string; // Custom cache key (default: endpoint)
}

export interface CacheStats {
    hits: number;
    misses: number;
    size: number;
    hitRate: number;
}

/**
 * Cache Manager
 * Manages API response caching with TTL and invalidation strategies
 */
export class CacheManager {
    private static instance: CacheManager;
    private cache: Map<string, CacheEntry> = new Map();
    private stats = {
        hits: 0,
        misses: 0,
    };

    // Default TTL: 5 minutes
    private defaultTTL = 5 * 60 * 1000;

    private constructor() {
        this.initialize();
    }

    static getInstance(): CacheManager {
        if (!CacheManager.instance) {
            CacheManager.instance = new CacheManager();
        }
        return CacheManager.instance;
    }

    /**
     * Initialize cache manager
     */
    private async initialize(): Promise<void> {
        await this.loadPersistedCache();
        // Setup cleanup interval (every 5 minutes)
        setInterval(() => this.cleanup(), 5 * 60 * 1000);
    }

    /**
     * Generate cache key
     */
    private generateKey(endpoint: string, params?: any): string {
        if (!params) {
            return endpoint;
        }
        const paramString = JSON.stringify(params);
        return `${endpoint}:${paramString}`;
    }

    /**
     * Set cache entry
     */
    async set<T>(
        endpoint: string,
        data: T,
        options: CacheOptions = {}
    ): Promise<void> {
        const {
            ttl = this.defaultTTL,
            persist = false,
            key,
        } = options;

        const cacheKey = key || endpoint;
        const entry: CacheEntry<T> = {
            data,
            timestamp: Date.now(),
            ttl,
        };

        this.cache.set(cacheKey, entry);

        if (persist) {
            await this.persistEntry(cacheKey, entry);
        }

        console.log(`[Cache] Cached: ${cacheKey} (TTL: ${ttl}ms)`);
    }

    /**
     * Get cache entry
     */
    get<T>(endpoint: string, params?: any): T | null {
        const cacheKey = this.generateKey(endpoint, params);
        const entry = this.cache.get(cacheKey);

        if (!entry) {
            this.stats.misses++;
            return null;
        }

        // Check if expired
        const age = Date.now() - entry.timestamp;
        if (age > entry.ttl) {
            this.cache.delete(cacheKey);
            this.stats.misses++;
            console.log(`[Cache] Expired: ${cacheKey}`);
            return null;
        }

        this.stats.hits++;
        console.log(`[Cache] Hit: ${cacheKey}`);
        return entry.data as T;
    }

    /**
     * Check if cache has valid entry
     */
    has(endpoint: string, params?: any): boolean {
        const cacheKey = this.generateKey(endpoint, params);
        const entry = this.cache.get(cacheKey);

        if (!entry) {
            return false;
        }

        const age = Date.now() - entry.timestamp;
        return age <= entry.ttl;
    }

    /**
     * Invalidate cache entry
     */
    invalidate(endpoint: string, params?: any): void {
        const cacheKey = this.generateKey(endpoint, params);
        this.cache.delete(cacheKey);
        console.log(`[Cache] Invalidated: ${cacheKey}`);
    }

    /**
     * Invalidate cache entries by pattern
     */
    invalidatePattern(pattern: string | RegExp): void {
        const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        let count = 0;

        for (const key of this.cache.keys()) {
            if (regex.test(key)) {
                this.cache.delete(key);
                count++;
            }
        }

        console.log(`[Cache] Invalidated ${count} entries matching pattern: ${pattern}`);
    }

    /**
     * Clear all cache
     */
    async clear(): Promise<void> {
        this.cache.clear();
        this.stats = { hits: 0, misses: 0 };

        try {
            await AsyncStorage.removeItem(CACHE_STORAGE_KEY);
        } catch (error) {
            console.error('[Cache] Failed to clear persisted cache:', error);
        }

        console.log('[Cache] Cleared all cache');
    }

    /**
     * Cleanup expired entries
     */
    cleanup(): void {
        const now = Date.now();
        let removed = 0;

        for (const [key, entry] of this.cache.entries()) {
            const age = now - entry.timestamp;
            if (age > entry.ttl) {
                this.cache.delete(key);
                removed++;
            }
        }

        if (removed > 0) {
            console.log(`[Cache] Cleaned up ${removed} expired entries`);
        }
    }

    /**
     * Get cache statistics
     */
    getStats(): CacheStats {
        const total = this.stats.hits + this.stats.misses;
        const hitRate = total > 0 ? (this.stats.hits / total) * 100 : 0;

        return {
            hits: this.stats.hits,
            misses: this.stats.misses,
            size: this.cache.size,
            hitRate: parseFloat(hitRate.toFixed(2)),
        };
    }

    /**
     * Persist cache entry to AsyncStorage
     */
    private async persistEntry(key: string, entry: CacheEntry): Promise<void> {
        try {
            const cached = await this.getPersistedCache();
            cached[key] = entry;
            await AsyncStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cached));
        } catch (error) {
            console.error('[Cache] Failed to persist entry:', error);
        }
    }

    /**
     * Load persisted cache from AsyncStorage
     */
    private async loadPersistedCache(): Promise<void> {
        try {
            const cached = await this.getPersistedCache();
            const now = Date.now();

            for (const [key, entry] of Object.entries(cached)) {
                const age = now - entry.timestamp;
                // Only load non-expired entries
                if (age <= entry.ttl) {
                    this.cache.set(key, entry);
                }
            }

            console.log(`[Cache] Loaded ${this.cache.size} entries from storage`);
        } catch (error) {
            console.error('[Cache] Failed to load persisted cache:', error);
        }
    }

    /**
     * Get persisted cache object
     */
    private async getPersistedCache(): Promise<Record<string, CacheEntry>> {
        try {
            const data = await AsyncStorage.getItem(CACHE_STORAGE_KEY);
            return data ? JSON.parse(data) : {};
        } catch (error) {
            return {};
        }
    }

    /**
     * Set default TTL
     */
    setDefaultTTL(ttl: number): void {
        this.defaultTTL = ttl;
    }

    /**
     * Get default TTL
     */
    getDefaultTTL(): number {
        return this.defaultTTL;
    }
}

/**
 * Cache Strategy Types
 */
export enum CacheStrategy {
    CACHE_FIRST = 'cache-first', // Return cached if available, else fetch
    NETWORK_FIRST = 'network-first', // Fetch first, use cache as fallback
    CACHE_ONLY = 'cache-only', // Only return cached data
    NETWORK_ONLY = 'network-only', // Always fetch, ignore cache
    STALE_WHILE_REVALIDATE = 'stale-while-revalidate', // Return cache, fetch in background
}

/**
 * Helper functions for common cache operations
 */

/**
 * Cache-first strategy
 */
export async function cacheFirst<T>(
    endpoint: string,
    fetchFn: () => Promise<T>,
    ttl?: number
): Promise<T> {
    const cache = CacheManager.getInstance();
    const cached = cache.get<T>(endpoint);

    if (cached) {
        return cached;
    }

    const data = await fetchFn();
    await cache.set(endpoint, data, { ttl });
    return data;
}

/**
 * Network-first strategy
 */
export async function networkFirst<T>(
    endpoint: string,
    fetchFn: () => Promise<T>,
    ttl?: number
): Promise<T> {
    const cache = CacheManager.getInstance();

    try {
        const data = await fetchFn();
        await cache.set(endpoint, data, { ttl });
        return data;
    } catch (error) {
        // Fallback to cache on network error
        const cached = cache.get<T>(endpoint);
        if (cached) {
            console.log(`[Cache] Network failed, using cached data for ${endpoint}`);
            return cached;
        }
        throw error;
    }
}

/**
 * Stale-while-revalidate strategy
 */
export async function staleWhileRevalidate<T>(
    endpoint: string,
    fetchFn: () => Promise<T>,
    ttl?: number
): Promise<T> {
    const cache = CacheManager.getInstance();
    const cached = cache.get<T>(endpoint);

    // Fetch in background
    fetchFn()
        .then(data => cache.set(endpoint, data, { ttl }))
        .catch(error => console.error('[Cache] Background fetch failed:', error));

    // Return cached immediately if available
    if (cached) {
        return cached;
    }

    // If no cache, wait for fetch
    return await fetchFn();
}

export default CacheManager;
