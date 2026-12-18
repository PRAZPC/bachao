import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type DevicePosition = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  timestamp: number;
};
export const recentPositionAge = 20_000;
export const navigationPositionAge = 15 * 60_000;
const listeners = new Set<() => void>();
let latestPosition: DevicePosition | null = null;
let generation = 0;
let permissionRequest: Promise<boolean> | undefined;
let lastKnownRequest: Promise<void> | undefined;
let currentRequest: { highAccuracy: boolean; result: Promise<DevicePosition | null> } | undefined;

export function accuracyMeters(accuracy: unknown): number | null {
  return typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0 ? accuracy : null;
}

export function locationAccuracyText(accuracy: unknown, prefix = '±') {
  const meters = accuracyMeters(accuracy);
  return meters === null ? 'Accuracy unavailable' : prefix + Math.ceil(meters) + ' m';
}

export function locationAccuracyContext(position: DevicePosition, lastKnown: boolean) {
  const meters = accuracyMeters(position.accuracyM);
  const status = lastKnown ? 'Last known' : meters !== null && meters > 50 ? 'Approximate' : 'Current position';
  return status + ' · ' + locationAccuracyText(meters);
}

export function getDevicePosition() {
  return latestPosition;
}

export function subscribeDevicePosition(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function recentDevicePosition(maxAge: number) {
  return latestPosition && Date.now() - latestPosition.timestamp <= maxAge ? latestPosition : null;
}

export function rememberDevicePosition({ coords, timestamp }: {
  coords: { latitude: number; longitude: number; accuracy?: number | null };
  timestamp: number;
}) {
  const { latitude, longitude, accuracy } = coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0) ||
    !Number.isFinite(timestamp) || timestamp <= 0 || timestamp > Date.now() + 5000) return null;
  const accuracyM = accuracyMeters(accuracy);
  const next = { latitude, longitude, accuracyM, timestamp };
  if (latestPosition && (timestamp < latestPosition.timestamp ||
    (timestamp === latestPosition.timestamp && (accuracyM ?? Infinity) >= (latestPosition.accuracyM ?? Infinity)))) {
    return latestPosition;
  }
  latestPosition = next;
  listeners.forEach(listener => listener());
  return next;
}

export function clearDevicePosition() {
  generation++;
  currentRequest = undefined;
  lastKnownRequest = undefined;
  if (!latestPosition) return;
  latestPosition = null;
  listeners.forEach(listener => listener());
}

export async function checkDeviceLocationPermission(ask = true): Promise<boolean> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && ask && permission.canAskAgain) {
      permissionRequest ??= Location.requestForegroundPermissionsAsync()
        .then(result => result.granted)
        .finally(() => { permissionRequest = undefined; });
      if (await permissionRequest) return true;
    }
    if (!permission.granted && !permissionRequest) clearDevicePosition();
    return permission.granted;
  } catch {
    return false;
  }
}

export function seedLastKnownDevicePosition() {
  if (lastKnownRequest) return lastKnownRequest;
  const requestGeneration = generation;
  lastKnownRequest = Promise.resolve()
    .then(() => Location.getLastKnownPositionAsync({ maxAge: navigationPositionAge }))
    .then(position => {
      if (position && requestGeneration === generation) rememberDevicePosition(position);
    }).catch(() => {})
    .finally(() => {
      if (requestGeneration === generation) lastKnownRequest = undefined;
    });
  return lastKnownRequest;
}

export function refreshDevicePosition(highAccuracy = false): Promise<DevicePosition | null> {
  const requestGeneration = generation;
  if (currentRequest) {
    if (!highAccuracy || currentRequest.highAccuracy) return currentRequest.result;
    return currentRequest.result.then(() =>
      requestGeneration === generation ? refreshDevicePosition(true) : null);
  }
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 8000); });
  const reading = Promise.resolve()
    .then(() => Location.getCurrentPositionAsync({
      accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: false,
      // Expo's web adapter otherwise accepts a browser reading of any age.
      ...(Platform.OS === 'web' ? { maximumAge: 0 } : {}),
    }))
    .then(position => requestGeneration === generation ? rememberDevicePosition(position) : null)
    .catch(() => null);
  const result = Promise.race([reading, timeout]).finally(() => {
    clearTimeout(timer);
    if (requestGeneration === generation) currentRequest = undefined;
  });
  currentRequest = { highAccuracy, result };
  return result;
}
