/**
 * Alert Notifications Service
 * Sends push notifications for critical events
 */

import MonitoringService, { Alert } from './monitoring.service';

// Optional: If expo-notifications is installed, import it
let Notifications: any = null;
try {
    Notifications = require('expo-notifications');

    // Configure notification handler
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
        }),
    });
} catch (e) {
    console.warn('[Alerts] expo-notifications not available, notifications disabled');
}

export class AlertNotificationService {
    private static instance: AlertNotificationService;
    private monitoring: MonitoringService;
    private unsubscribe?: () => void;

    private constructor() {
        this.monitoring = MonitoringService.getInstance();
    }

    static getInstance(): AlertNotificationService {
        if (!AlertNotificationService.instance) {
            AlertNotificationService.instance = new AlertNotificationService();
        }
        return AlertNotificationService.instance;
    }

    /**
     * Initialize alert notifications
     */
    async initialize(): Promise<void> {
        if (!Notifications) {
            console.warn('[Alerts] Notifications not available');
            return;
        }

        // Request permissions
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            console.warn('[Alerts] Notification permission not granted');
            return;
        }

        // Subscribe to alerts
        this.unsubscribe = this.monitoring.onAlert((alert) => {
            this.sendNotification(alert);
        });

        console.log('[Alerts] Alert notifications initialized');
    }

    /**
     * Send notification for alert
     */
    private async sendNotification(alert: Alert): Promise<void> {
        if (!Notifications) {
            return;
        }

        // Only send notifications for critical alerts
        if (alert.severity !== 'critical') {
            return;
        }

        try {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: `🚨 ${alert.component} Alert`,
                    body: alert.message,
                    data: { alert },
                    sound: true,
                    priority: Notifications.AndroidNotificationPriority?.HIGH,
                },
                trigger: null, // Immediate
            });

            console.log('[Alerts] Notification sent:', alert.component);
        } catch (error) {
            console.error('[Alerts] Failed to send notification:', error);
        }
    }

    /**
     * Send custom alert
     */
    async sendCustomAlert(title: string, message: string): Promise<void> {
        if (!Notifications) {
            return;
        }

        try {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title,
                    body: message,
                    sound: true,
                },
                trigger: null,
            });
        } catch (error) {
            console.error('[Alerts] Failed to send custom alert:', error);
        }
    }

    /**
     * Stop alert notifications
     */
    stop(): void {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = undefined;
        }
        console.log('[Alerts] Alert notifications stopped');
    }
}

export default AlertNotificationService;
