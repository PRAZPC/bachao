import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeNavigation } from '../../components/home/HomeControls';
import { ServiceDirectory } from '../../components/services/ServiceDirectoryPanel';
import { useServiceLocation } from '../../components/services/useServiceLocation';

export default function OfflineServicesScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const navBottom = Math.max(22, bottom + 8);
  const reduced = useReducedMotion();
  const { location, locating, denied, refreshLocation } = useServiceLocation(true);
  const mapState = useMemo(() => ({
    point: location ? { lat: location.latitude, lng: location.longitude } : null,
    bottom: navBottom + 74, activity: true, recenter: 0, reducedMotion: reduced,
  }), [location, navBottom, reduced]);

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <HomeMap state={mapState} />
    <ServiceDirectory top={Math.max(60, top + 18)} bottom={navBottom + 108}
      reduced={reduced} location={location} locating={locating} locationDenied={denied} onRefreshLocation={refreshLocation}
      onEmergency={() => router.replace('/(offline)/emergency-type')} />
    <HomeNavigation selected="services" bottom={navBottom} reduced={reduced} onSelect={tab => {
      if (tab === 'home') {
        if (router.canGoBack()) router.back();
        else router.replace('/(offline)/emergency-type');
      }
      if (tab === 'activity') router.replace({ pathname: '/(online)/home', params: { tab: 'activity' } });
      if (tab === 'profile') router.push('/(online)/profile');
    }} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
});
