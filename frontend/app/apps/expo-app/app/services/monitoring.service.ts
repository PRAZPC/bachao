/**
 * Monitoring Service
 * Centralized service for monitoring middleware health and metrics
 */

import {
    OfflineQueueManager,
    CacheManager,
    WebSocketManager,
    WebSocketState,
    CircuitBreaker,
} from '../services/api';
import NetInfo from '@react-native-community/netinfo';

export interface SystemHealth {
    overall: 'healthy' | 'degraded' | 'critical';
    components: {
        offlineQueue: ComponentHealth;
        cache: ComponentHealth;
        websocket: ComponentHealth;
        network: ComponentHealth;
        circuitBreaker: ComponentHealth;
    };
    metrics: SystemMetrics;
    alerts: Alert[];
}

export interface ComponentHealth {
    status: 'healthy' | 'warning' | 'critical';
    message: string;
    value?: number;
}

export interface SystemMetrics {
    queueSize: number;
    cacheHitRate: number;
    cacheSize: number;
    wsState: WebSocketState;
    networkConnected: boolean;
    errorRate?: number;
}

export interface Alert {
    id: string;
    severity: 'info' | 'warning' | 'critical';
    component: string;
    message: string;
    timestamp: Date;
    acknowledged: boolean;
}

export interface MonitoringConfig {
    thresholds: {
        queueSize: { warning: number; critical: number };
        cacheHitRate: { warning: number; critical: number };
        errorRate: { warning: number; critical: number };
    };
    checkInterval: number; // milliseconds
    alertRetention: number; // milliseconds
}

const DEFAULT_CONFIG: MonitoringConfig = {
    thresholds: {
        queueSize: { warning: 50, critical: 100 },
        cacheHitRate: { warning: 0.5, critical: 0.3 },
        errorRate: { warning: 0.05, critical: 0.1 },
    },
    checkInterval: 30000, // 30 seconds
    alertRetention: 3600000, // 1 hour
};

type HealthCheckCallback = (health: SystemHealth) => void;
type AlertCallback = (alert: Alert) => void;

/**
 * Monitoring Service
 */
export class MonitoringService {
    private static instance: MonitoringService;
    private config: MonitoringConfig;
    private alerts: Alert[] = [];
    private healthCheckInterval?: NodeJS.Timeout;
    private healthCheckCallbacks: Set<HealthCheckCallback> = new Set();
    private alertCallbacks: Set<AlertCallback> = new Set();
    private lastHealth?: SystemHealth;

    private constructor(config?: Partial<MonitoringConfig>) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    static getInstance(config?: Partial<MonitoringConfig>): MonitoringService {
        if (!MonitoringService.instance) {
            MonitoringService.instance = new MonitoringService(config);
        }
        return MonitoringService.instance;
    }

    /**
     * Start monitoring
     */
    start(): void {
        if (this.healthCheckInterval) {
            return;
        }

        console.log('[Monitoring] Starting health checks...');

        // Initial check
        this.performHealthCheck();

        // Set up periodic checks
        this.healthCheckInterval = setInterval(() => {
            this.performHealthCheck();
        }, this.config.checkInterval);
    }

    /**
     * Stop monitoring
     */
    stop(): void {
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
            this.healthCheckInterval = undefined;
        }
        console.log('[Monitoring] Stopped health checks');
    }

    /**
     * Perform health check
     */
    private async performHealthCheck(): Promise<void> {
        const health = await this.getSystemHealth();
        this.lastHealth = health;

        // Notify listeners
        this.notifyHealthCheckCallbacks(health);

        // Check for new alerts
        this.checkForAlerts(health);

        // Clean old alerts
        this.cleanOldAlerts();
    }

    /**
     * Get current system health
     */
    async getSystemHealth(): Promise<SystemHealth> {
        const metrics = await this.collectMetrics();
        const components = this.evaluateComponentHealth(metrics);
        const overall = this.determineOverallHealth(components);
        const alerts = this.getActiveAlerts();

        return {
            overall,
            components,
            metrics,
            alerts,
        };
    }

    /**
     * Collect system metrics
     */
    private async collectMetrics(): Promise<SystemMetrics> {
        const queue = OfflineQueueManager.getInstance();
        const cache = CacheManager.getInstance();
        const netInfo = await NetInfo.fetch();

        const cacheStats = cache.getStats();

        return {
            queueSize: queue.getQueueSize(),
            cacheHitRate: cacheStats.hitRate / 100,
            cacheSize: cacheStats.size,
            wsState: WebSocketState.DISCONNECTED, // You'd get this from actual WS instance
            networkConnected: netInfo.isConnected ?? false,
        };
    }

    /**
     * Evaluate component health
     */
    private evaluateComponentHealth(metrics: SystemMetrics): SystemHealth['components'] {
        return {
            offlineQueue: this.evaluateQueueHealth(metrics.queueSize),
            cache: this.evaluateCacheHealth(metrics.cacheHitRate),
            websocket: this.evaluateWebSocketHealth(metrics.wsState),
            network: this.evaluateNetworkHealth(metrics.networkConnected),
            circuitBreaker: this.evaluateCircuitBreakerHealth(),
        };
    }

    /**
     * Evaluate queue health
     */
    private evaluateQueueHealth(queueSize: number): ComponentHealth {
        const { warning, critical } = this.config.thresholds.queueSize;

        if (queueSize >= critical) {
            return {
                status: 'critical',
                message: `Offline queue is critical (${queueSize} items). Check connectivity.`,
                value: queueSize,
            };
        } else if (queueSize >= warning) {
            return {
                status: 'warning',
                message: `Offline queue building up (${queueSize} items).`,
                value: queueSize,
            };
        } else {
            return {
                status: 'healthy',
                message: `Queue size normal (${queueSize} items)`,
                value: queueSize,
            };
        }
    }

    /**
     * Evaluate cache health
     */
    private evaluateCacheHealth(hitRate: number): ComponentHealth {
        const { warning, critical } = this.config.thresholds.cacheHitRate;

        if (hitRate < critical) {
            return {
                status: 'critical',
                message: `Low cache hit rate (${(hitRate * 100).toFixed(1)}%)`,
                value: hitRate,
            };
        } else if (hitRate < warning) {
            return {
                status: 'warning',
                message: `Cache hit rate below target (${(hitRate * 100).toFixed(1)}%)`,
                value: hitRate,
            };
        } else {
            return {
                status: 'healthy',
                message: `Cache performing well (${(hitRate * 100).toFixed(1)}% hit rate)`,
                value: hitRate,
            };
        }
    }

    /**
     * Evaluate WebSocket health
     */
    private evaluateWebSocketHealth(state: WebSocketState): ComponentHealth {
        switch (state) {
            case WebSocketState.CONNECTED:
                return { status: 'healthy', message: 'WebSocket connected' };
            case WebSocketState.CONNECTING:
            case WebSocketState.RECONNECTING:
                return { status: 'warning', message: 'WebSocket reconnecting' };
            case WebSocketState.FAILED:
                return { status: 'critical', message: 'WebSocket connection failed' };
            default:
                return { status: 'warning', message: 'WebSocket disconnected' };
        }
    }

    /**
     * Evaluate network health
     */
    private evaluateNetworkHealth(connected: boolean): ComponentHealth {
        if (connected) {
            return { status: 'healthy', message: 'Network connected' };
        } else {
            return { status: 'critical', message: 'No network connection' };
        }
    }

    /**
     * Evaluate circuit breaker health
     */
    private evaluateCircuitBreakerHealth(): ComponentHealth {
        // You'd check actual circuit breaker instances here
        return { status: 'healthy', message: 'Circuit breaker closed' };
    }

    /**
     * Determine overall health
     */
    private determineOverallHealth(
        components: SystemHealth['components']
    ): SystemHealth['overall'] {
        const statuses = Object.values(components).map(c => c.status);

        if (statuses.includes('critical')) {
            return 'critical';
        } else if (statuses.includes('warning')) {
            return 'degraded';
        } else {
            return 'healthy';
        }
    }

    /**
     * Check for new alerts
     */
    private checkForAlerts(health: SystemHealth): void {
        // Queue size alerts
        if (health.components.offlineQueue.status === 'critical') {
            this.createAlert('critical', 'OfflineQueue', health.components.offlineQueue.message);
        } else if (health.components.offlineQueue.status === 'warning') {
            this.createAlert('warning', 'OfflineQueue', health.components.offlineQueue.message);
        }

        // Cache alerts
        if (health.components.cache.status === 'critical') {
            this.createAlert('critical', 'Cache', health.components.cache.message);
        }

        // Network alerts
        if (health.components.network.status === 'critical') {
            this.createAlert('critical', 'Network', health.components.network.message);
        }

        // WebSocket alerts
        if (health.components.websocket.status === 'critical') {
            this.createAlert('critical', 'WebSocket', health.components.websocket.message);
        }
    }

    /**
     * Create alert
     */
    private createAlert(severity: Alert['severity'], component: string, message: string): void {
        // Check if similar alert already exists
        const exists = this.alerts.some(
            alert => !alert.acknowledged && alert.component === component && alert.message === message
        );

        if (exists) {
            return;
        }

        const alert: Alert = {
            id: `${Date.now()}-${Math.random().toString(36).substring(7)}`,
            severity,
            component,
            message,
            timestamp: new Date(),
            acknowledged: false,
        };

        this.alerts.push(alert);
        console.log(`[Monitoring] Alert: [${severity}] ${component}: ${message}`);

        // Notify listeners
        this.notifyAlertCallbacks(alert);
    }

    /**
     * Acknowledge alert
     */
    acknowledgeAlert(alertId: string): void {
        const alert = this.alerts.find(a => a.id === alertId);
        if (alert) {
            alert.acknowledged = true;
        }
    }

    /**
     * Get active alerts
     */
    getActiveAlerts(): Alert[] {
        return this.alerts.filter(alert => !alert.acknowledged);
    }

    /**
     * Clean old alerts
     */
    private cleanOldAlerts(): void {
        const cutoff = Date.now() - this.config.alertRetention;
        this.alerts = this.alerts.filter(
            alert => alert.timestamp.getTime() > cutoff
        );
    }

    /**
     * Subscribe to health checks
     */
    onHealthCheck(callback: HealthCheckCallback): () => void {
        this.healthCheckCallbacks.add(callback);
        return () => this.healthCheckCallbacks.delete(callback);
    }

    /**
     * Subscribe to alerts
     */
    onAlert(callback: AlertCallback): () => void {
        this.alertCallbacks.add(callback);
        return () => this.alertCallbacks.delete(callback);
    }

    /**
     * Notify health check callbacks
     */
    private notifyHealthCheckCallbacks(health: SystemHealth): void {
        this.healthCheckCallbacks.forEach(callback => {
            try {
                callback(health);
            } catch (error) {
                console.error('[Monitoring] Health check callback error:', error);
            }
        });
    }

    /**
     * Notify alert callbacks
     */
    private notifyAlertCallbacks(alert: Alert): void {
        this.alertCallbacks.forEach(callback => {
            try {
                callback(alert);
            } catch (error) {
                console.error('[Monitoring] Alert callback error:', error);
            }
        });
    }

    /**
     * Get last health check result
     */
    getLastHealth(): SystemHealth | undefined {
        return this.lastHealth;
    }
}

export default MonitoringService;
