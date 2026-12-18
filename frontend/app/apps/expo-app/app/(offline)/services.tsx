import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeNavigation } from '../../components/home/HomeControls';
import { HomeTabPane } from '../../components/home/HomeTabPane';
import { ServiceDirections } from '../../components/services/ServiceDirections';
import type { DirectoryPlace } from '../../components/services/serviceDirectory';
import type { HomeMapState } from '../services/homeMapHtml';
import { ServiceDirectory } from '../../components/services/ServiceDirectoryPanel';
import { useServiceLocation } from '../../components/services/useServiceLocation';

export default function OfflineServicesScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const navBottom = Math.max(22, bottom + 8);
  const reduced = useReducedMotion();
  const { location, locating, denied, refreshLocation } = useServiceLocation(true);
  const [destination, setDestination] = useState<DirectoryPlace | null>(null);
  const [directionsMap, setDirectionsMap] = useState<HomeMapState | null>(null);
  const closeDirections = useCallback(() => {
    setDestination(null);
    setDirectionsMap(null);
  }, []);
  const openEmergency = () => router.replace('/(offline)/emergency-type');
  useFocusEffect(useCallback(() => {
    if (!destination) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      closeDirections();
      return true;
    });
    return () => listener.remove();
  }, [closeDirections, destination]));
  const mapState = useMemo(() => ({
    point: location ? { lat: location.latitude, lng: location.longitude } : null,
    bottom: navBottom + 74, activity: !destination, recenter: 0, reducedMotion: reduced,
  }), [destination, location, navBottom, reduced]);

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <HomeMap state={destination ? directionsMap ?? mapState : mapState} keepLocationActive />
    <HomeTabPane name="services" active={!destination} reduced={reduced}>
      <ServiceDirectory top={Math.max(60, top + 18)} bottom={navBottom + 108}
        reduced={reduced} animateEntrance={false} location={location} locating={locating}
        locationDenied={denied} onRefreshLocation={refreshLocation}
        onDirections={setDestination} onEmergency={openEmergency} />
    </HomeTabPane>
    {destination ? (
      <ServiceDirections place={destination} offline={false} reduced={reduced}
        onBack={closeDirections} onMapChange={setDirectionsMap} onEmergency={openEmergency} />
    ) : (
      <HomeNavigation selected="services" bottom={navBottom} reduced={reduced} onSelect={tab => {
        if (tab === 'home') {
          if (router.canGoBack()) router.back();
          else openEmergency();
        }
        if (tab === 'activity') router.replace({ pathname: '/(online)/home', params: { tab: 'activity' } });
        if (tab === 'profile') router.push('/(online)/profile');
      }} />
    )}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
});
