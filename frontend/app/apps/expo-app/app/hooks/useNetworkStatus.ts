// frontend/app/expo-apps/app/hooks/useNetworkStatus.ts
import { useEffect, useState } from 'react';

import { Platform } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);
  // Connected and not known to be without internet (isInternetReachable is null while unknown).
  const [canReachInternet, setCanReachInternet] = useState(true);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    let active = true;
    const apply = (state: NetInfoState) => {
      if (!active) return;
      // Some browsers keep a Connection object even while navigator reports offline.
      const browserOffline = web && window.navigator.onLine === false;
      const connected = !browserOffline && state.isConnected === true;
      setIsOnline(connected);
      setCanReachInternet(connected && state.isInternetReachable !== false);
      setIsChecking(false);
    };
    const refresh = () => { void NetInfo.fetch().then(apply).catch(() => {}); };
    const unsubscribe = NetInfo.addEventListener(apply);

    if (web) {
      window.addEventListener('online', refresh);
      window.addEventListener('offline', refresh);
    }
    refresh();

    return () => {
      active = false;
      unsubscribe();
      if (web) {
        window.removeEventListener('online', refresh);
        window.removeEventListener('offline', refresh);
      }
    };
  }, []);

  return { isOnline, canReachInternet, isChecking };
}
