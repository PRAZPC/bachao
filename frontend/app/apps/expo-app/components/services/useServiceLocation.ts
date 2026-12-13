import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { LocationService } from '../../app/services/locationService';
import type { ServiceLocation } from './serviceDirectory';

const maxFixAge = 15 * 60 * 1000;

export function useServiceLocation(enabled: boolean) {
  const [location, setLocation] = useState<ServiceLocation | null>(null);
  const [locating, setLocating] = useState(true);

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
        if (current) {
          setLocation(fix.kind !== 'unavailable' && Date.now() - fix.timestamp <= maxFixAge ? fix : null);
        }
      } catch {
        if (current) setLocation(null);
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
  }, [enabled]));

  return { location, locating };
}
