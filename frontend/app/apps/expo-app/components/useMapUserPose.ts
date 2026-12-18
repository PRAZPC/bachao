import { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { recentDevicePosition, recentPositionAge, rememberDevicePosition, type DevicePosition } from '../app/services/devicePosition';
import type { MapUserPose } from '../app/services/mapUserMarker';

export function useMapUserPose(onPose: (pose: MapUserPose | null) => void, enabled: boolean, retryWhenLocated: boolean) {
  const focused = useIsFocused();
  const startWatch = useRef<(() => void) | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!enabled || !focused || !foreground) return;

    let active = true;
    let checking = false;
    let watching = false;
    let point: MapUserPose['point'] | null = null;
    let heading: number | null = null;
    let lastHeadingAt = 0;
    const cleanup: (() => void)[] = [];
    const track = (source: Promise<Location.LocationSubscription>) => {
      void source.then(sub => {
        if (active) cleanup.push(() => sub.remove());
        else sub.remove();
      }).catch(() => {});
    };
    const publish = () => { if (active && point) onPose({ point, heading }); };
    const publishPosition = (fix: DevicePosition) => {
      if (point?.lat === fix.latitude && point.lng === fix.longitude) return;
      point = { lat: fix.latitude, lng: fix.longitude };
      publish();
    };
    const updatePoint = (position: Parameters<typeof rememberDevicePosition>[0]) => {
      if (!active) return;
      const fix = rememberDevicePosition(position);
      if (fix) publishPosition(fix);
    };
    const updateHeading = (next: number | null) => {
      if (!active) return;
      if (heading === next || (heading !== null && next !== null && Date.now() - lastHeadingAt < 80)) return;
      heading = next;
      lastHeadingAt = Date.now();
      publish();
    };

    const nativeHeading = (reading: Location.LocationHeadingObject) => {
      const angle = reading.trueHeading >= 0 ? reading.trueHeading : reading.magHeading;
      updateHeading(reading.accuracy >= 1 && Number.isFinite(angle) && angle >= 0 ? angle % 360 : null);
    };
    const browserHeading = (reading: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
      const angle = reading.webkitCompassHeading ?? (reading.absolute && reading.alpha != null ? 360 - reading.alpha : null);
      if (typeof angle === 'number' && Number.isFinite(angle) && angle >= 0) updateHeading(angle % 360);
    };

    startWatch.current = () => {
      if (checking || watching) return;
      checking = true;
      void Location.getForegroundPermissionsAsync().then(permission => {
        if (!active || !permission.granted) return;
        watching = true;
        const lastFix = recentDevicePosition(recentPositionAge);
        if (lastFix) publishPosition(lastFix);
        if (Platform.OS === 'web') {
          const geolocation = navigator.geolocation;
          if (!geolocation) return;
          const watch = geolocation.watchPosition(updatePoint, () => {}, { maximumAge: 5000 });
          cleanup.push(() => geolocation.clearWatch(watch));
          window.addEventListener('deviceorientationabsolute', browserHeading);
          window.addEventListener('deviceorientation', browserHeading);
          cleanup.push(() => {
            window.removeEventListener('deviceorientationabsolute', browserHeading);
            window.removeEventListener('deviceorientation', browserHeading);
          });
        } else {
          track(Location.watchPositionAsync({
            accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 2,
          }, updatePoint));
          track(Location.watchHeadingAsync(nativeHeading));
        }
      }).catch(() => {}).finally(() => { checking = false; });

    };
    startWatch.current();

    return () => {
      active = false;
      startWatch.current = null;
      cleanup.forEach(remove => remove());
      onPose(null);
    };
  }, [enabled, focused, foreground, onPose]);

  useEffect(() => {
    if (retryWhenLocated) startWatch.current?.();
  }, [retryWhenLocated]);
}
