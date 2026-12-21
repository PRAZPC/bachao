import AsyncStorage from '@react-native-async-storage/async-storage';
import ApiClient from './client';
import type { DevicePosition } from '../devicePosition';

export type ShareDuration = 'hour' | 'manual' | 'report';
export type ShareContact = { id: string; name: string; available: boolean };
type SharePosition = {
  id: number; active: boolean; duration: ShareDuration; expires_at: string | null;
  started_at: string; updated_at: string; latitude: number; longitude: number; accuracy: number | null;
};
export type OwnLocationShare = SharePosition & { recipients: string[] };
export type ReceivedLocationShare = SharePosition & { sender: string };

const root = '/users/location-shares';
const options = { retries: 0, timeoutMs: 8000 };
const positionBody = ({ latitude, longitude, accuracyM }: DevicePosition) => ({ latitude, longitude, accuracy: accuracyM });

export const LiveLocationService = {
  mine: () => ApiClient.get<{ share: OwnLocationShare | null }>(root + '/mine', undefined, options),
  contacts: () => ApiClient.get<{ contacts: ShareContact[] }>(root + '/recipients', undefined, options),
  received: () => ApiClient.get<{ shares: ReceivedLocationShare[] }>(root + '/received', undefined, options),
  start: (contact_ids: string[], duration: ShareDuration, reference: string | undefined, position: DevicePosition) =>
    ApiClient.post<OwnLocationShare>(root, { contact_ids, duration, reference, position: positionBody(position) }, options),
  update: (id: number, position: DevicePosition) => ApiClient.put(root + '/' + id + '/position', positionBody(position), options),
  stop: (id: number) => ApiClient.post<OwnLocationShare>(root + '/' + id + '/stop', undefined, options),
};

let locationSharingPaused = false;
const pauseListeners = new Set<() => void>();

export function isLocationSharingPaused() {
  return locationSharingPaused;
}

export function subscribeLocationSharingPause(listener: () => void) {
  pauseListeners.add(listener);
  return () => { pauseListeners.delete(listener); };
}

export function setLocationSharingPaused(paused: boolean) {
  if (paused === locationSharingPaused) return;
  locationSharingPaused = paused;
  pauseListeners.forEach(listener => listener());
}

const pendingStops = new Set<string>();
const originKey = 'bachao.live-location.origin';
const shareKey = ({ id, started_at }: OwnLocationShare) => id + '.' + started_at;
const stopKey = (share: OwnLocationShare) => 'bachao.live-location.stop.' + shareKey(share);

export async function rememberLocationOrigin(share: OwnLocationShare) {
  await AsyncStorage.setItem(originKey, shareKey(share));
}

export async function isLocationOrigin(share: OwnLocationShare) {
  return (await AsyncStorage.getItem(originKey)) === shareKey(share);
}

export async function queueLocationStop(share: OwnLocationShare) {
  const key = stopKey(share);
  pendingStops.add(key);
  await AsyncStorage.setItem(key, '1');
}

export async function locationStopPending(share: OwnLocationShare) {
  const key = stopKey(share);
  return pendingStops.has(key) || (await AsyncStorage.getItem(key)) === '1';
}

export async function confirmLocationStop(share: OwnLocationShare) {
  const stopped = await LiveLocationService.stop(share.id);
  const key = stopKey(share);
  pendingStops.delete(key);
  await AsyncStorage.removeItem(key).catch(() => {});
  return stopped;
}
