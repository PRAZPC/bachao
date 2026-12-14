import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeNavigation } from '../../components/home/HomeControls';
import { ServiceDirectory } from '../../components/services/ServiceDirectoryPanel';
import { reportCategoryForService } from '../../components/services/serviceDirectory';
import { useServiceLocation } from '../../components/services/useServiceLocation';

export default function OfflineServicesScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const navBottom = Math.max(22, bottom + 8);
  const reduced = useReducedMotion();
  const { location: point, locating } = useServiceLocation(true);

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <HomeMap state={{
      point: point ? { lat: point.latitude, lng: point.longitude } : null,
      bottom: navBottom + 74, activity: true, recenter: 0, reducedMotion: reduced,
    }} />
    <ServiceDirectory top={Math.max(60, top + 18)} bottom={navBottom + 108}
      reduced={reduced} location={point} locating={locating}
      onReport={kind => router.push({ pathname: '/(offline)/sos-preview',
        params: { type: reportCategoryForService(kind).type, delivery: 'sms' } })} />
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
