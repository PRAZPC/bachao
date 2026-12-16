import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';

import { LocationService } from '../../app/services/locationService';
import type { ServiceLocation } from './serviceDirectory';

const maxFixAge = 15 * 60 * 1000;

export function useServiceLocation(enabled: boolean) {
  const [location, setLocation] = useState<ServiceLocation | null>(null);
  const [locating, setLocating] = useState(true);
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refreshLocation = useCallback(() => setAttempt(value => value + 1), []);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    let current = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      setLocating(true);
      try {
        const fix = await LocationService.getLocationForSOS();
        const permission = await Location.getForegroundPermissionsAsync();
        if (!current) return;
        setDenied(!permission.granted);
        setLocation(permission.granted && fix.kind !== 'unavailable' &&
          Date.now() - fix.timestamp <= maxFixAge ? fix : null);
      } catch {
        if (current) {
          setDenied(false);
          setLocation(null);
        }
      } finally {
        pending = false;
        if (current) setLocating(false);
      }
    }
    void refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, [attempt, enabled]));

  return { location, locating, denied, refreshLocation };
}
