import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import ApiClient from '../../app/services/api/client';
import { findDirectoryPlace, type DirectoryPlace } from './serviceDirectory';

async function storageKey() {
  const token = await ApiClient.getToken();
  const encoded = token?.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
  if (!encoded) return null;
  // This subject only chooses a local storage slot. It does not authorize an API request.
  const { sub } = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
  return typeof sub === 'string' && sub ? 'bachao:nearby-destination:v1:' + encodeURIComponent(sub) : null;
}

let writes = Promise.resolve();

export function useNearbyDestination(restore: boolean, persist: boolean, onRestore: () => void) {
  const [destination, setDestination] = useState<DirectoryPlace | null>(null);
  const interacted = useRef(false);
  const cancelRestore = useCallback(() => { interacted.current = true; }, []);

  useEffect(() => {
    if (!restore || interacted.current) return;
    let mounted = true;
    const session = ApiClient.getSessionVersion();
    void (async () => {
      await writes;
      const key = await storageKey();
      const id = key && await AsyncStorage.getItem(key);
      const place = id && findDirectoryPlace(id);
      if (!place || !mounted || interacted.current || session !== ApiClient.getSessionVersion()) return;
      setDestination(place);
      onRestore();
    })().catch(() => {});
    return () => { mounted = false; };
  }, [onRestore, restore]);

  const selectDestination = useCallback((place: DirectoryPlace | null) => {
    cancelRestore();
    setDestination(place);
    if (!persist) return;
    const session = ApiClient.getSessionVersion();
    writes = writes.then(async () => {
      if (session !== ApiClient.getSessionVersion()) return;
      const key = await storageKey();
      if (!key || session !== ApiClient.getSessionVersion()) return;
      // Only save the public directory ID. Routes and the user's location are transient.
      if (place) await AsyncStorage.setItem(key, place.id);
      else await AsyncStorage.removeItem(key);
    }).catch(() => {});
  }, [cancelRestore, persist]);

  return { destination, selectDestination, cancelRestore };
}
