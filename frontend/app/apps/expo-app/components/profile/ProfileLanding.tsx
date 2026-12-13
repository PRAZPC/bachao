import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationService, type CachedLocation } from '../../app/services/locationService';
import { HomeNavigation, type HomeTab } from '../home/HomeControls';
import { HomeMap } from '../home/HomeMap';
import { ProfileTab } from './ProfileTab';

export function ProfileLanding({ demo }: { demo: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const bottom = Math.max(22, insets.bottom + 8);
  const [location, setLocation] = useState<CachedLocation | null>(null);

  useFocusEffect(useCallback(() => {
    if (demo) return;
    let active = true;
    void LocationService.getCurrentLocation().then(value => {
      if (!active) return;
      const fallback = LocationService.getDefaultLocation();
      const isFallback = value.latitude === fallback.latitude && value.longitude === fallback.longitude;
      setLocation(isFallback ? null : value);
    }).catch(() => {
      if (active) setLocation(null);
    });
    return () => { active = false; };
  }, [demo]));

  function select(tab: HomeTab) {
    if (tab === 'profile') return;
    router.dismissTo({
      pathname: '/(online)/home',
      params: { profileDestination: tab, profileVisit: String(Date.now()) },
    });
  }

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <HomeMap state={{
      point: location ? { lat: location.latitude, lng: location.longitude } : null,
      bottom: bottom + 74, activity: true, recenter: 0, reducedMotion: reduced,
    }} />
    <ProfileTab top={Math.max(60, insets.top + 18)} bottom={bottom + 108} reduced={reduced}
      location={location} demo={demo}
      onOpenAccount={() => router.push('/(online)/account-details')}
      onSignOut={() => router.push({ pathname: '/(online)/account-details', params: { action: 'sign-out' } })} />
    <HomeNavigation selected="profile" bottom={bottom} reduced={reduced} onSelect={select} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
});
