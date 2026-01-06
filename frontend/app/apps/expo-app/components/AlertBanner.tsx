/**
 * Alert Banner Component
 * In-app alert banner for real-time notifications
 */

import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated } from 'react-native';
import MonitoringService, { Alert } from '../app/services/monitoring.service';

export const AlertBanner: React.FC = () => {
    const [alert, setAlert] = useState<Alert | null>(null);
    const [fadeAnim] = useState(new Animated.Value(0));

    useEffect(() => {
        const monitoring = MonitoringService.getInstance();

        const unsubscribe = monitoring.onAlert((newAlert) => {
            // Show critical and warning alerts
            if (newAlert.severity === 'critical' || newAlert.severity === 'warning') {
                setAlert(newAlert);

                // Fade in
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }).start();

                // Auto-hide after 10 seconds
                setTimeout(() => {
                    dismissAlert();
                }, 10000);
            }
        });

        return () => unsubscribe();
    }, []);

    const dismissAlert = () => {
        Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
        }).start(() => {
            setAlert(null);
        });
    };

    const acknowledgeAndDismiss = () => {
        if (alert) {
            const monitoring = MonitoringService.getInstance();
            monitoring.acknowledgeAlert(alert.id);
            dismissAlert();
        }
    };

    if (!alert) {
        return null;
    }

    const getBannerStyle = () => {
        switch (alert.severity) {
            case 'critical':
                return styles.bannerCritical;
            case 'warning':
                return styles.bannerWarning;
            default:
                return styles.bannerInfo;
        }
    };

    return (
        <Animated.View
            style={[
                styles.banner,
                getBannerStyle(),
                { opacity: fadeAnim },
            ]}
        >
            <View style={styles.bannerContent}>
                <Text style={styles.bannerTitle}>
                    {alert.severity === 'critical' ? '🚨' : '⚠️'} {alert.component}
                </Text>
                <Text style={styles.bannerMessage}>{alert.message}</Text>
            </View>
            <TouchableOpacity onPress={acknowledgeAndDismiss} style={styles.dismissButton}>
                <Text style={styles.dismissText}>✕</Text>
            </TouchableOpacity>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    banner: {
        position: 'absolute',
        top: 50,
        left: 16,
        right: 16,
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
        zIndex: 1000,
    },
    bannerCritical: {
        backgroundColor: '#F44336',
    },
    bannerWarning: {
        backgroundColor: '#FF9800',
    },
    bannerInfo: {
        backgroundColor: '#2196F3',
    },
    bannerContent: {
        flex: 1,
    },
    bannerTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#fff',
        marginBottom: 4,
    },
    bannerMessage: {
        fontSize: 14,
        color: '#fff',
    },
    dismissButton: {
        padding: 8,
        marginLeft: 8,
    },
    dismissText: {
        fontSize: 20,
        color: '#fff',
        fontWeight: 'bold',
    },
});

export default AlertBanner;
