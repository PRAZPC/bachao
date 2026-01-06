/**
 * WebSocket Middleware
 * Manages WebSocket connections with auto-reconnection and message queuing
 */

import { API_CONFIG } from '../../config/api.config';

export interface WebSocketConfig {
    url: string;
    protocols?: string | string[];
    reconnectInterval?: number;
    maxReconnectAttempts?: number;
    heartbeatInterval?: number;
}

export interface WebSocketMessage {
    type: string;
    data: any;
    timestamp?: number;
}

export enum WebSocketState {
    CONNECTING = 'connecting',
    CONNECTED = 'connected',
    DISCONNECTED = 'disconnected',
    RECONNECTING = 'reconnecting',
    FAILED = 'failed',
}

type MessageHandler = (message: WebSocketMessage) => void;
type StateChangeHandler = (state: WebSocketState) => void;
type ErrorHandler = (error: Event) => void;

/**
 * WebSocket Manager with auto-reconnection
 */
export class WebSocketManager {
    private ws: WebSocket | null = null;
    private config: Required<WebSocketConfig>;
    private state: WebSocketState = WebSocketState.DISCONNECTED;
    private reconnectAttempts = 0;
    private reconnectTimeout: NodeJS.Timeout | null = null;
    private heartbeatInterval: NodeJS.Timeout | null = null;
    private messageQueue: WebSocketMessage[] = [];

    // Event handlers
    private messageHandlers: Set<MessageHandler> = new Set();
    private stateChangeHandlers: Set<StateChangeHandler> = new Set();
    private errorHandlers: Set<ErrorHandler> = new Set();

    constructor(config: WebSocketConfig) {
        this.config = {
            url: config.url,
            protocols: config.protocols || [],
            reconnectInterval: config.reconnectInterval || 5000,
            maxReconnectAttempts: config.maxReconnectAttempts || 10,
            heartbeatInterval: config.heartbeatInterval || 30000,
        };
    }

    /**
     * Connect to WebSocket
     */
    connect(): void {
        if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
            console.log('[WebSocket] Already connected or connecting');
            return;
        }

        this.setState(WebSocketState.CONNECTING);
        console.log(`[WebSocket] Connecting to ${this.config.url}`);

        try {
            this.ws = new WebSocket(this.config.url, this.config.protocols);
            this.setupEventHandlers();
        } catch (error) {
            console.error('[WebSocket] Connection error:', error);
            this.handleReconnect();
        }
    }

    /**
     * Disconnect from WebSocket
     */
    disconnect(): void {
        console.log('[WebSocket] Disconnecting');

        this.stopHeartbeat();
        this.stopReconnect();

        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }

        this.setState(WebSocketState.DISCONNECTED);
    }

    /**
     * Send message
     */
    send(message: WebSocketMessage): void {
        const messageWithTimestamp = {
            ...message,
            timestamp: message.timestamp || Date.now(),
        };

        if (this.state === WebSocketState.CONNECTED && this.ws) {
            try {
                this.ws.send(JSON.stringify(messageWithTimestamp));
                console.log('[WebSocket] Sent:', message.type);
            } catch (error) {
                console.error('[WebSocket] Send error:', error);
                this.queueMessage(messageWithTimestamp);
            }
        } else {
            console.log('[WebSocket] Not connected, queuing message');
            this.queueMessage(messageWithTimestamp);
        }
    }

    /**
     * Queue message for later delivery
     */
    private queueMessage(message: WebSocketMessage): void {
        this.messageQueue.push(message);
        console.log(`[WebSocket] Queued message, queue size: ${this.messageQueue.length}`);
    }

    /**
     * Send all queued messages
     */
    private sendQueuedMessages(): void {
        if (this.messageQueue.length === 0) {
            return;
        }

        console.log(`[WebSocket] Sending ${this.messageQueue.length} queued messages`);

        const messages = [...this.messageQueue];
        this.messageQueue = [];

        for (const message of messages) {
            this.send(message);
        }
    }

    /**
     * Setup WebSocket event handlers
     */
    private setupEventHandlers(): void {
        if (!this.ws) return;

        this.ws.onopen = () => {
            console.log('[WebSocket] Connected');
            this.reconnectAttempts = 0;
            this.setState(WebSocketState.CONNECTED);
            this.startHeartbeat();
            this.sendQueuedMessages();
        };

        this.ws.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data) as WebSocketMessage;
                this.notifyMessageHandlers(message);
            } catch (error) {
                console.error('[WebSocket] Failed to parse message:', error);
            }
        };

        this.ws.onerror = (error) => {
            console.error('[WebSocket] Error:', error);
            this.notifyErrorHandlers(error);
        };

        this.ws.onclose = (event) => {
            console.log(`[WebSocket] Closed: ${event.code} - ${event.reason}`);
            this.stopHeartbeat();

            if (this.state !== WebSocketState.DISCONNECTED) {
                this.handleReconnect();
            }
        };
    }

    /**
     * Handle reconnection with exponential backoff
     */
    private handleReconnect(): void {
        if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
            console.error('[WebSocket] Max reconnect attempts reached');
            this.setState(WebSocketState.FAILED);
            return;
        }

        this.setState(WebSocketState.RECONNECTING);
        this.reconnectAttempts++;

        // Exponential backoff: 5s, 10s, 20s, 40s, etc.
        const delay = this.config.reconnectInterval * Math.pow(2, this.reconnectAttempts - 1);
        const maxDelay = 60000; // Cap at 1 minute
        const actualDelay = Math.min(delay, maxDelay);

        console.log(`[WebSocket] Reconnecting in ${actualDelay}ms (attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts})`);

        this.reconnectTimeout = setTimeout(() => {
            this.connect();
        }, actualDelay);
    }

    /**
     * Start heartbeat/ping
     */
    private startHeartbeat(): void {
        this.stopHeartbeat();

        this.heartbeatInterval = setInterval(() => {
            if (this.state === WebSocketState.CONNECTED) {
                this.send({ type: 'ping', data: {} });
            }
        }, this.config.heartbeatInterval);
    }

    /**
     * Stop heartbeat
     */
    private stopHeartbeat(): void {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }

    /**
     * Stop reconnection attempts
     */
    private stopReconnect(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
        this.reconnectAttempts = 0;
    }

    /**
     * Set state and notify handlers
     */
    private setState(newState: WebSocketState): void {
        if (this.state !== newState) {
            this.state = newState;
            this.notifyStateChangeHandlers(newState);
        }
    }

    /**
     * Get current state
     */
    getState(): WebSocketState {
        return this.state;
    }

    /**
     * Subscribe to messages
     */
    onMessage(handler: MessageHandler): () => void {
        this.messageHandlers.add(handler);
        return () => this.messageHandlers.delete(handler);
    }

    /**
     * Subscribe to state changes
     */
    onStateChange(handler: StateChangeHandler): () => void {
        this.stateChangeHandlers.add(handler);
        return () => this.stateChangeHandlers.delete(handler);
    }

    /**
     * Subscribe to errors
     */
    onError(handler: ErrorHandler): () => void {
        this.errorHandlers.add(handler);
        return () => this.errorHandlers.delete(handler);
    }

    /**
     * Notify message handlers
     */
    private notifyMessageHandlers(message: WebSocketMessage): void {
        this.messageHandlers.forEach(handler => {
            try {
                handler(message);
            } catch (error) {
                console.error('[WebSocket] Message handler error:', error);
            }
        });
    }

    /**
     * Notify state change handlers
     */
    private notifyStateChangeHandlers(state: WebSocketState): void {
        this.stateChangeHandlers.forEach(handler => {
            try {
                handler(state);
            } catch (error) {
                console.error('[WebSocket] State change handler error:', error);
            }
        });
    }

    /**
     * Notify error handlers
     */
    private notifyErrorHandlers(error: Event): void {
        this.errorHandlers.forEach(handler => {
            try {
                handler(error);
            } catch (error) {
                console.error('[WebSocket] Error handler error:', error);
            }
        });
    }

    /**
     * Get queue size
     */
    getQueueSize(): number {
        return this.messageQueue.length;
    }

    /**
     * Clear message queue
     */
    clearQueue(): void {
        this.messageQueue = [];
    }

    /**
     * Cleanup
     */
    destroy(): void {
        this.disconnect();
        this.messageHandlers.clear();
        this.stateChangeHandlers.clear();
        this.errorHandlers.clear();
        this.messageQueue = [];
    }
}

/**
 * Create WebSocket manager for incidents
 */
export function createIncidentWebSocket(token?: string): WebSocketManager {
    const wsUrl = API_CONFIG.WS_URL || 'ws://localhost:8000/ws';
    const url = `${wsUrl}/incidents${token ? `?token=${token}` : ''}`;

    return new WebSocketManager({ url });
}

/**
 * Create WebSocket manager for guardians
 */
export function createGuardianWebSocket(token?: string): WebSocketManager {
    const wsUrl = API_CONFIG.WS_URL || 'ws://localhost:8000/ws';
    const url = `${wsUrl}/guardians${token ? `?token=${token}` : ''}`;

    return new WebSocketManager({ url });
}

export default WebSocketManager;
