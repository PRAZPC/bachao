import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useNetworkStatus } from '../app/hooks/useNetworkStatus';
import ApiClient from '../app/services/api/client';
import { confirmLocationStop, isLocationOrigin, isLocationSharingPaused, locationStopPending, LiveLocationService, subscribeLocationSharingPause } from '../app/services/api/liveLocation';
import { checkDeviceLocationPermission, recentPositionAge, refreshDevicePosition } from '../app/services/devicePosition';

export const ownShareKey = (session: number) => ['live-location', 'mine', session] as const;

export function LiveLocationPublisher() {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const [signedInSession, setSignedInSession] = useState<number>();
  const { canReachInternet } = useNetworkStatus();
  const sharingPaused = useSyncExternalStore(subscribeLocationSharingPause, isLocationSharingPaused, isLocationSharingPaused);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const client = useQueryClient();
  useEffect(() => {
    let current = true;
    void ApiClient.getToken().then(token => {
      if (current) setSignedInSession(token ? session : undefined);
    });
    return () => { current = false; };
  }, [session]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  const enabled = foreground && canReachInternet && !sharingPaused && signedInSession === session;
  const own = useQuery({ queryKey: ownShareKey(session), queryFn: LiveLocationService.mine, enabled,
    staleTime: 5000, refetchInterval: ({ state }) => enabled && state.data?.share?.active ? 15_000 : false, retry: false });
  const share = useRef(own.data?.share);
  share.current = own.data?.share;
  const id = enabled && own.data?.share?.active ? own.data.share.id : null;

  useEffect(() => {
    if (!id) return;
    let current = true;
    let pending = false;
    let lastTimestamp = 0;
    const publish = async () => {
      if (!current || pending || isLocationSharingPaused()) return;
      pending = true;
      try {
        const active = share.current;
        if (active?.id !== id) return;
        if (await locationStopPending(active)) {
          if (!current || isLocationSharingPaused() || ApiClient.getSessionVersion() !== session) return;
          const stopped = await confirmLocationStop(active);
          if (current) client.setQueryData(ownShareKey(session), { share: stopped });
          return;
        }
        if (!await isLocationOrigin(active) || !current || !await checkDeviceLocationPermission(false) || !current) return;
        const fix = await refreshDevicePosition();
        if (!current || AppState.currentState === 'background' || ApiClient.getSessionVersion() !== session ||
            !fix || Date.now() - fix.timestamp > recentPositionAge || fix.timestamp <= lastTimestamp) return;
        if (await locationStopPending(active) || !current || isLocationSharingPaused() || ApiClient.getSessionVersion() !== session) return;
        await LiveLocationService.update(id, fix);
        lastTimestamp = fix.timestamp;
      } catch (error) {
        if (current && (error as { statusCode?: number })?.statusCode === 409) {
          void client.invalidateQueries({ queryKey: ownShareKey(session) });
        }
      } finally {
        pending = false;
      }
    };
    void publish();
    const interval = setInterval(() => void publish(), 15_000);
    return () => { current = false; clearInterval(interval); };
  }, [client, id, session]);

  return null;
}
