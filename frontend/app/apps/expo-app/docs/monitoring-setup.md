# Monitoring & Alerts - Setup Guide

## Quick Setup

### 1. Initialize Monitoring Service

In your app's root component (e.g., `App.tsx`):

```typescript
import MonitoringService from '@/services/monitoring.service';
import AlertNotificationService from '@/services/alert-notification.service';

// On app startup
useEffect(() => {
    // Initialize monitoring
    const monitoring = MonitoringService.getInstance({
        thresholds: {
            queueSize: { warning: 50, critical: 100 },
            cacheHitRate: { warning: 0.5, critical: 0.3 },
            errorRate: { warning: 0.05, critical: 0.1 },
        },
        checkInterval: 30000, // Check every 30 seconds
    });
    
    monitoring.start();

    // Initialize alerts
    const alerts = AlertNotificationService.getInstance();
    alerts.initialize();

    return () => {
        monitoring.stop();
        alerts.stop();
    };
}, []);
```

### 2. Add Monitoring Dashboard to Your App

```typescript
import MonitoringDashboard from '@/components/MonitoringDashboard';

// In your settings/admin screen
<MonitoringDashboard />
```

### 3. Add Alert Banner (Optional)

```typescript
import { AlertBanner } from '@/services/alert-notification.service';

// In your root component
<View>
    <AlertBanner />
    {/* Your other components */}
</View>
```

---

## What Gets Monitored

✅ **Offline Queue** - Alerts if > 50 items  
✅ **Cache Performance** - Alerts if hit rate < 50%  
✅ **WebSocket** - Alerts if disconnected  
✅ **Network** - Alerts if offline  
✅ **Circuit Breaker** - Alerts if open  

---

## Alert Levels

- **INFO** - Informational only
- **WARNING** - Attention needed
- **CRITICAL** - Immediate action required (sends push notification)

---

## Customization

### Custom Thresholds

```typescript
const monitoring = MonitoringService.getInstance({
    thresholds: {
        queueSize: { warning: 30, critical: 75 },
        cacheHitRate: { warning: 0.6, critical: 0.4 },
    },
});
```

### Custom Alerts

```typescript
import AlertNotificationService from '@/services/alert-notification.service';

const alerts = AlertNotificationService.getInstance();
await alerts.sendCustomAlert('Custom Alert', 'Something happened!');
```

### Subscribe to Health Updates

```typescript
const monitoring = MonitoringService.getInstance();

const unsubscribe = monitoring.onHealthCheck((health) => {
    console.log('System status:', health.overall);
    console.log('Queue size:', health.metrics.queueSize);
});

// Cleanup
unsubscribe();
```

---

## Dashboard Features

- 📊 Real-time health status
- 🚨 Active alerts list
- 🔧 Component status cards
- 📈 Metrics display
- 🔄 Pull-to-refresh

---

## Example: Emergency Monitoring

```typescript
// Monitor critical SOS queue
monitoring.onHealthCheck((health) => {
    if (health.components.offlineQueue.status === 'critical') {
        // Take action: notify admin, show warning
        console.error('Critical: SOS queue at', health.metrics.queueSize);
    }
});
```

---

## Files Created

- `app/services/monitoring.service.ts` - Core monitoring logic
- `app/services/alert-notification.service.ts` - Push notifications & banners  
- `components/MonitoringDashboard.tsx` - Visual dashboard

---

**You're all set!** The monitoring system will automatically track your middleware and alert you to critical issues. 🎯
