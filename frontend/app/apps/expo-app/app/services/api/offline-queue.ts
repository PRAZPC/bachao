/**
 * Offline Queue Middleware
 * Queues failed requests when offline and retries when connection is restored
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { ApiClient } from './client';

const QUEUE_STORAGE_KEY = 'bachao_offline_queue';

export interface QueuedRequest {
    id: string;
    endpoint: string;
    method: string;
    data?: any;
    timestamp: number;
    priority: number;
    retryCount: number;
    maxRetries: number;
}

export enum RequestPriority {
    LOW = 0,
    NORMAL = 1,
    HIGH = 2,
    CRITICAL = 3, // SOS requests
}

/**
 * Offline Queue Manager
 * Manages queuing and retrying of failed requests
 */
export class OfflineQueueManager {
    private static instance: OfflineQueueManager;
    private queue: QueuedRequest[] = [];
    private isProcessing = false;
    private isOnline = true;
    private listeners: Set<() => void> = new Set();
    private unsubscribeNetInfo?: () => void;

    private constructor() {
        this.initialize();
    }

    static getInstance(): OfflineQueueManager {
        if (!OfflineQueueManager.instance) {
            OfflineQueueManager.instance = new OfflineQueueManager();
        }
        return OfflineQueueManager.instance;
    }

    /**
     * Initialize the queue manager
     */
    private async initialize(): Promise<void> {
        // Load persisted queue
        await this.loadQueue();

        // Listen to network changes
        this.unsubscribeNetInfo = NetInfo.addEventListener((state: NetInfoState) => {
            const wasOnline = this.isOnline;
            this.isOnline = state.isConnected ?? false;

            // If we just came online, process queue
            if (!wasOnline && this.isOnline) {
                console.log('[Offline Queue] Connection restored, processing queue');
                this.processQueue();
            }
        });

        // Check initial network state
        const netInfo = await NetInfo.fetch();
        this.isOnline = netInfo.isConnected ?? false;
    }

    /**
     * Add request to queue
     */
    async addToQueue(
        endpoint: string,
        method: string,
        data?: any,
        priority: RequestPriority = RequestPriority.NORMAL,
        maxRetries: number = 3
    ): Promise<string> {
        const request: QueuedRequest = {
            id: `${Date.now()}-${Math.random().toString(36).substring(7)}`,
            endpoint,
            method,
            data,
            timestamp: Date.now(),
            priority,
            retryCount: 0,
            maxRetries,
        };

        this.queue.push(request);

        // Sort queue by priority (highest first)
        this.queue.sort((a, b) => b.priority - a.priority);

        await this.persistQueue();
        this.notifyListeners();

        console.log(`[Offline Queue] Added request: ${method} ${endpoint} (Priority: ${priority})`);

        // Try to process immediately if online
        if (this.isOnline && !this.isProcessing) {
            this.processQueue();
        }

        return request.id;
    }

    /**
     * Process the queue
     */
    async processQueue(): Promise<void> {
        if (this.isProcessing || !this.isOnline || this.queue.length === 0) {
            return;
        }

        this.isProcessing = true;
        console.log(`[Offline Queue] Processing ${this.queue.length} queued request(s)`);

        const processedIds: string[] = [];

        for (const request of this.queue) {
            try {
                // Attempt to execute the request
                await this.executeRequest(request);

                // Success - mark for removal
                processedIds.push(request.id);
                console.log(`[Offline Queue] Successfully processed: ${request.method} ${request.endpoint}`);

            } catch (error: any) {
                request.retryCount++;

                // Check if we should retry
                if (request.retryCount >= request.maxRetries) {
                    console.error(
                        `[Offline Queue] Max retries (${request.maxRetries}) reached for ${request.endpoint}`,
                        error
                    );
                    processedIds.push(request.id);
                } else {
                    console.warn(
                        `[Offline Queue] Retry ${request.retryCount}/${request.maxRetries} failed for ${request.endpoint}`,
                        error
                    );
                }
            }
        }

        // Remove processed requests
        this.queue = this.queue.filter(req => !processedIds.includes(req.id));

        await this.persistQueue();
        this.notifyListeners();

        this.isProcessing = false;

        // If we still have items and we're online, continue processing
        if (this.queue.length > 0 && this.isOnline) {
            // Add small delay to prevent hammering
            setTimeout(() => this.processQueue(), 1000);
        }
    }

    /**
     * Execute a queued request
     */
    private async executeRequest(request: QueuedRequest): Promise<any> {
        const { endpoint, method, data } = request;

        switch (method.toUpperCase()) {
            case 'GET':
                return await ApiClient.get(endpoint, data);
            case 'POST':
                return await ApiClient.post(endpoint, data);
            case 'PUT':
                return await ApiClient.put(endpoint, data);
            case 'PATCH':
                return await ApiClient.patch(endpoint, data);
            case 'DELETE':
                return await ApiClient.delete(endpoint);
            default:
                throw new Error(`Unsupported method: ${method}`);
        }
    }

    /**
     * Persist queue to storage
     */
    private async persistQueue(): Promise<void> {
        try {
            await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(this.queue));
        } catch (error) {
            console.error('[Offline Queue] Failed to persist queue:', error);
        }
    }

    /**
     * Load queue from storage
     */
    private async loadQueue(): Promise<void> {
        try {
            const data = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
            if (data) {
                this.queue = JSON.parse(data);
                console.log(`[Offline Queue] Loaded ${this.queue.length} queued request(s)`);
            }
        } catch (error) {
            console.error('[Offline Queue] Failed to load queue:', error);
        }
    }

    /**
     * Get current queue
     */
    getQueue(): QueuedRequest[] {
        return [...this.queue];
    }

    /**
     * Get queue size
     */
    getQueueSize(): number {
        return this.queue.length;
    }

    /**
     * Clear the queue
     */
    async clearQueue(): Promise<void> {
        this.queue = [];
        await this.persistQueue();
        this.notifyListeners();
        console.log('[Offline Queue] Queue cleared');
    }

    /**
     * Remove specific request from queue
     */
    async removeFromQueue(requestId: string): Promise<void> {
        this.queue = this.queue.filter(req => req.id !== requestId);
        await this.persistQueue();
        this.notifyListeners();
    }

    /**
     * Subscribe to queue changes
     */
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    /**
     * Notify all listeners of queue changes
     */
    private notifyListeners(): void {
        this.listeners.forEach(listener => listener());
    }

    /**
     * Cleanup
     */
    destroy(): void {
        if (this.unsubscribeNetInfo) {
            this.unsubscribeNetInfo();
        }
        this.listeners.clear();
    }
}

/**
 * Helper function to queue a request
 */
export async function queueRequest(
    endpoint: string,
    method: string,
    data?: any,
    priority: RequestPriority = RequestPriority.NORMAL
): Promise<string> {
    const manager = OfflineQueueManager.getInstance();
    return manager.addToQueue(endpoint, method, data, priority);
}

/**
 * Helper function to queue an SOS request (highest priority)
 */
export async function queueSOSRequest(endpoint: string, data: any): Promise<string> {
    return queueRequest(endpoint, 'POST', data, RequestPriority.CRITICAL);
}

export default OfflineQueueManager;
