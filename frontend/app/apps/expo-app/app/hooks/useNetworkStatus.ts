// frontend/app/expo-apps/app/hooks/useNetworkStatus.ts
import { useEffect, useState } from 'react';

import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);
  // Connected and not known to be without internet (isInternetReachable is null while unknown).
  const [canReachInternet, setCanReachInternet] = useState(true);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const apply = (state: NetInfoState) => {
      setIsOnline(state.isConnected ?? false);
      setCanReachInternet(!!state.isConnected && state.isInternetReachable !== false);
      setIsChecking(false);
    };

    const unsubscribe = NetInfo.addEventListener(apply);

    // Check initial state
    NetInfo.fetch().then(apply);

    return () => unsubscribe();
  }, []);

  return { isOnline, canReachInternet, isChecking };
}
