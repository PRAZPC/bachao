import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  checkDeviceLocationPermission, getDevicePosition, navigationPositionAge, recentDevicePosition,
  recentPositionAge, refreshDevicePosition, seedLastKnownDevicePosition, subscribeDevicePosition,
} from '../services/devicePosition';
import { FRESH_MAX_AGE_MS, type SOSFix } from '../services/locationService';

export function useForegroundLocation(enabled: boolean) {
  const position = useSyncExternalStore(subscribeDevicePosition, getDevicePosition, getDevicePosition);
  const [access, setAccess] = useState<'checking' | 'granted' | 'denied'>('checking');
  const [pending, setPending] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const lastAttempt = useRef(0);
  const refreshLocation = useCallback(() => setAttempt(value => value + 1), []);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let active = true;
    let sequence = 0;
    async function load(ask: boolean, force = false) {
      const request = ++sequence;
      const current = () => active && sequence === request;
      setPending(true);
      const granted = await checkDeviceLocationPermission(ask);
      if (!current()) return;
      setAccess(granted ? 'granted' : 'denied');
      if (granted) {
        if (!recentDevicePosition(navigationPositionAge)) await seedLastKnownDevicePosition();
        if (!current()) return;
        if (force || !recentDevicePosition(recentPositionAge)) await refreshDevicePosition(force);
      }
      if (current()) setPending(false);
    }
    const force = attempt !== lastAttempt.current;
    lastAttempt.current = attempt;
    void load(true, force);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void load(false);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [attempt, enabled]));

  const available = enabled && access === 'granted' && position &&
    Date.now() - position.timestamp <= navigationPositionAge ? position : null;
  const kind = available && Date.now() - available.timestamp <= FRESH_MAX_AGE_MS ? 'fresh' : 'last_known';
  const fix = useMemo<SOSFix | null>(() => available ? { ...available, kind } : null, [available, kind]);
  return {
    location: available,
    fix,
    locating: pending && !available,
    refreshing: pending,
    denied: access === 'denied',
    refreshLocation,
  };
}
