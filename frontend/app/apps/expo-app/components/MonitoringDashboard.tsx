/**
 * Monitoring Dashboard Component
 * Visual dashboard for system health and metrics
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import MonitoringService, { SystemHealth, Alert } from '../app/services/monitoring.service';

export const MonitoringDashboard: React.FC = () => {
    const [health, setHealth] = useState<SystemHealth | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const monitoring = MonitoringService.getInstance();

        // Start monitoring
        monitoring.start();

        // Subscribe to health updates
        const unsubscribe = monitoring.onHealthCheck((newHealth: SystemHealth) => {
            setHealth(newHealth);
        });

        // Get initial health
        monitoring.getSystemHealth().then(setHealth);

        return () => {
            unsubscribe();
        };
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        const monitoring = MonitoringService.getInstance();
        const newHealth = await monitoring.getSystemHealth();
        setHealth(newHealth);
        setRefreshing(false);
    };

    const acknowledgeAlert = (alertId: string) => {
        const monitoring = MonitoringService.getInstance();
        monitoring.acknowledgeAlert(alertId);
        // Trigger refresh
        onRefresh();
    };

    if (!health) {
        return (
            <View style={styles.container}>
                <Text style={styles.loading}>Loading system health...</Text>
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
        >
            {/* Overall Health Status */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>System Health</Text>
                <View style={[styles.statusCard, getHealthStyle(health.overall)]}>
                    <Text style={styles.statusText}>
                        {health.overall.toUpperCase()}
                    </Text>
                </View>
            </View>

            {/* Active Alerts */}
            {health.alerts.length > 0 && (
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>
                        Active Alerts ({health.alerts.length})
                    </Text>
                    {health.alerts.map((alert) => (
                        <AlertCard
                            key={alert.id}
                            alert={alert}
                            onAcknowledge={acknowledgeAlert}
                        />
                    ))}
                </View>
            )}

            {/* Component Health */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Components</Text>

                <ComponentCard
                    name="Offline Queue"
                    health={health.components.offlineQueue}
                    icon="📦"
                />
                <ComponentCard
                    name="Cache"
                    health={health.components.cache}
                    icon="💾"
                />
                <ComponentCard
                    name="WebSocket"
                    health={health.components.websocket}
                    icon="🔌"
                />
                <ComponentCard
                    name="Network"
                    health={health.components.network}
                    icon="📡"
                />
                <ComponentCard
                    name="Circuit Breaker"
                    health={health.components.circuitBreaker}
                    icon="⚡"
                />
            </View>

            {/* Metrics */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Metrics</Text>

                <MetricCard
                    label="Queue Size"
                    value={health.metrics.queueSize.toString()}
                    icon="📦"
                />
                <MetricCard
                    label="Cache Hit Rate"
                    value={`${(health.metrics.cacheHitRate * 100).toFixed(1)}%`}
                    icon="💾"
                />
                <MetricCard
                    label="Cache Size"
                    value={health.metrics.cacheSize.toString()}
                    icon="📊"
                />
                <MetricCard
                    label="WebSocket"
                    value={health.metrics.wsState}
                    icon="🔌"
                />
                <MetricCard
                    label="Network"
                    value={health.metrics.networkConnected ? 'Connected' : 'Offline'}
                    icon="📡"
                />
            </View>
        </ScrollView>
    );
};

// Alert Card Component
const AlertCard: React.FC<{
    alert: Alert;
    onAcknowledge: (id: string) => void;
}> = ({ alert, onAcknowledge }) => {
    const getSeverityStyle = () => {
        switch (alert.severity) {
            case 'critical':
                return styles.alertCritical;
            case 'warning':
                return styles.alertWarning;
            default:
                return styles.alertInfo;
        }
    };

    return (
        <View style={[styles.alertCard, getSeverityStyle()]}>
            <View style={styles.alertHeader}>
                <Text style={styles.alertSeverity}>
                    {alert.severity.toUpperCase()}
                </Text>
                <Text style={styles.alertComponent}>{alert.component}</Text>
            </View>
            <Text style={styles.alertMessage}>{alert.message}</Text>
            <Text style={styles.alertTime}>
                {alert.timestamp.toLocaleTimeString()}
            </Text>
            <TouchableOpacity
                style={styles.acknowledgeButton}
                onPress={() => onAcknowledge(alert.id)}
            >
                <Text style={styles.acknowledgeButtonText}>Acknowledge</Text>
            </TouchableOpacity>
        </View>
    );
};

// Component Card
const ComponentCard: React.FC<{
    name: string;
    health: any;
    icon: string;
}> = ({ name, health, icon }) => {
    const getStatusStyle = () => {
        switch (health.status) {
            case 'healthy':
                return styles.componentHealthy;
            case 'warning':
                return styles.componentWarning;
            case 'critical':
                return styles.componentCritical;
            default:
                return styles.componentHealthy;
        }
    };

    return (
        <View style={[styles.componentCard, getStatusStyle()]}>
            <Text style={styles.componentIcon}>{icon}</Text>
            <View style={styles.componentInfo}>
                <Text style={styles.componentName}>{name}</Text>
                <Text style={styles.componentMessage}>{health.message}</Text>
            </View>
            <View style={[styles.statusDot, getStatusStyle()]} />
        </View>
    );
};

// Metric Card
const MetricCard: React.FC<{
    label: string;
    value: string;
    icon: string;
}> = ({ label, value, icon }) => {
    return (
        <View style={styles.metricCard}>
            <Text style={styles.metricIcon}>{icon}</Text>
            <View style={styles.metricInfo}>
                <Text style={styles.metricLabel}>{label}</Text>
                <Text style={styles.metricValue}>{value}</Text>
            </View>
        </View>
    );
};

// Helper function
const getHealthStyle = (status: string) => {
    switch (status) {
        case 'healthy':
            return styles.healthyStatus;
        case 'degraded':
            return styles.degradedStatus;
        case 'critical':
            return styles.criticalStatus;
        default:
            return styles.healthyStatus;
    }
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    loading: {
        fontSize: 16,
        textAlign: 'center',
        marginTop: 50,
        color: '#666',
    },
    section: {
        margin: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 12,
        color: '#333',
    },
    statusCard: {
        padding: 24,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    statusText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#fff',
    },
    healthyStatus: {
        backgroundColor: '#4CAF50',
    },
    degradedStatus: {
        backgroundColor: '#FF9800',
    },
    criticalStatus: {
        backgroundColor: '#F44336',
    },
    alertCard: {
        padding: 16,
        borderRadius: 8,
        marginBottom: 12,
        borderLeftWidth: 4,
    },
    alertCritical: {
        backgroundColor: '#FFEBEE',
        borderLeftColor: '#F44336',
    },
    alertWarning: {
        backgroundColor: '#FFF3E0',
        borderLeftColor: '#FF9800',
    },
    alertInfo: {
        backgroundColor: '#E3F2FD',
        borderLeftColor: '#2196F3',
    },
    alertHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    alertSeverity: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#666',
    },
    alertComponent: {
        fontSize: 12,
        color: '#666',
    },
    alertMessage: {
        fontSize: 14,
        color: '#333',
        marginBottom: 8,
    },
    alertTime: {
        fontSize: 12,
        color: '#999',
        marginBottom: 12,
    },
    acknowledgeButton: {
        backgroundColor: '#2196F3',
        padding: 8,
        borderRadius: 4,
        alignItems: 'center',
    },
    acknowledgeButtonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    componentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: '#fff',
        borderRadius: 8,
        marginBottom: 8,
        borderLeftWidth: 4,
    },
    componentHealthy: {
        borderLeftColor: '#4CAF50',
    },
    componentWarning: {
        borderLeftColor: '#FF9800',
    },
    componentCritical: {
        borderLeftColor: '#F44336',
    },
    componentIcon: {
        fontSize: 32,
        marginRight: 12,
    },
    componentInfo: {
        flex: 1,
    },
    componentName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
        marginBottom: 4,
    },
    componentMessage: {
        fontSize: 14,
        color: '#666',
    },
    statusDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
    },
    metricCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: '#fff',
        borderRadius: 8,
        marginBottom: 8,
    },
    metricIcon: {
        fontSize: 24,
        marginRight: 12,
    },
    metricInfo: {
        flex: 1,
    },
    metricLabel: {
        fontSize: 14,
        color: '#666',
        marginBottom: 4,
    },
    metricValue: {
        fontSize: 18,
        fontWeight: '600',
        color: '#333',
    },
});

export default MonitoringDashboard;
