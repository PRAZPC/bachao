import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Keyboard, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ActiveReporterSos from '../../components/ActiveReporterSos';
import RecoveredSmsReceipt from '../../components/RecoveredSmsReceipt';
import { EmergencySheet, emergencySheetHeight, type EmergencySheetState } from '../../components/home/EmergencySheet';
import { HomeNavigation, HomeToolbar, type HomeTab } from '../../components/home/HomeControls';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeActivity } from '../../components/home/HomeActivity';
import { SOSReview } from '../../components/reporting/SOSReview';
import { useHomeTileEntrance } from '../../components/home/useHomeTileEntrance';
import { type HomeCategory, type HomeProblem } from '../data/homeEmergencies';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { GuardiansService } from '../services/api/guardians.service';
import { OrganizationsService } from '../services/api/organization.service';
import { LocationService, type CachedLocation } from '../services/locationService';

const idle: EmergencySheetState = { kind: 'idle' };

function useHomeLocation() {
  const [where, setWhere] = useState<CachedLocation | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const generation = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const request = ++generation.current;
    setRefreshing(true);
    try {
      const next = await (refresh ? LocationService.forceUpdateLocation() : LocationService.getCurrentLocation());
      if (request === generation.current) {
        const fallback = LocationService.getDefaultLocation();
        const isDefault = next.latitude === fallback.latitude && next.longitude === fallback.longitude;
        setWhere(current => isDefault ? current : next);
      }
    } finally {
      if (request === generation.current) setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { generation.current++; };
  }, [load]));
  return { where, refreshing, load };
}

export default function HomeScreen() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const tileEntrance = useHomeTileEntrance(reduced);
  const { canReachInternet } = useNetworkStatus();
  const { where, refreshing, load } = useHomeLocation();
  const [manualOffline, setManualOffline] = useState(false);
  const [state, setState] = useState<EmergencySheetState>(idle);
  const [collapsed, setCollapsed] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [showActivity, setShowActivity] = useState(false);
  const [review, setReview] = useState<{ category: HomeCategory; problem?: HomeProblem } | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const closeReview = useCallback(() => setReview(null), []);
  const changeReview = useCallback(() => {
    setReview(null);
    setState(current => current.kind === 'category' ? current : { kind: 'search' });
  }, []);
  const [guardian, setGuardian] = useState(false);
  const [organization, setOrganization] = useState(false);

  useEffect(() => {
    let live = true;
    void GuardiansService.getMyProfile().then(() => { if (live) setGuardian(true); }).catch(() => {});
    void OrganizationsService.getAbilities().then(result => {
      if (live) setOrganization(!!result.can_receive_alerts);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (review) return false;
      if (showActivity) { setShowActivity(false); return true; }
      if (state.kind === 'idle') return false;
      Keyboard.dismiss();
      setState(idle);
      return true;
    });
    return () => subscription.remove();
  }, [review, showActivity, state.kind]));

  const offline = manualOffline || !canReachInternet;
  const top = Math.max(58, insets.top + 12);
  const navBottom = Math.max(22, insets.bottom + 8);
  const sheetBottom = navBottom + 74;
  const sheetHeight = Math.min(emergencySheetHeight(state), Math.max(150, height - sheetBottom - top - 50));
  const latitude = where?.latitude;
  const longitude = where?.longitude;
  const mapState = useMemo(() => ({
    point: latitude === undefined || longitude === undefined ? null : { lat: latitude, lng: longitude },
    bottom: sheetBottom + (review ? 487 : collapsed ? 40 : sheetHeight),
    recenter,
    activity: showActivity,
    reducedMotion: reduced,
  }), [collapsed, latitude, longitude, recenter, reduced, review, sheetBottom, sheetHeight, showActivity]);
  const place = where ? where.address || 'Current location' : refreshing ? 'Finding your location' : 'Location unavailable';
  const accuracy = where && Number.isFinite(where.accuracy) && where.accuracy > 0
    ? (where.accuracy > 50 ? 'Approximate' : 'Current position') + ' \u00b7 \u00b1' + Math.round(where.accuracy) + ' m'
    : where ? 'Accuracy unavailable' : 'Kathmandu map';

  function selectTab(tab: HomeTab) {
    if (reviewBusy) return;
    setReview(null);
    switch (tab) {
      case 'home':
        if (showActivity) { setShowActivity(false); return; }
        setState(idle);
        setCollapsed(false);
        return;
      case 'services': router.push('/(offline)/services'); return;
      case 'activity': setShowActivity(true); return;
      case 'profile': router.push('/(online)/profile');
    }
  }

  function showAlerts() {
    if (guardian && organization) {
      Alert.alert('Alerts', undefined, [
        { text: 'Guardian alerts', onPress: () => router.push('/(online)/guardian-incidents') },
        { text: 'Organization alerts', onPress: () => router.push('/(online)/organization-alerts') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else if (guardian) {
      router.push('/(online)/guardian-incidents');
    } else if (organization) {
      router.push('/(online)/organization-alerts');
    }
  }

  function report(category: HomeCategory, problem?: HomeProblem) {
    Keyboard.dismiss();
    setCollapsed(false);
    setReview({ category, problem });
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <HomeMap state={mapState} />
      {!showActivity && (<>
        <HomeToolbar top={top} location={place} accuracy={accuracy} offline={offline} onMode={setManualOffline}
          reduced={reduced} canAlert={guardian || organization} onAlerts={showAlerts} showRecenter={!!review || state.kind !== 'search'}
          onRecenter={() => { setRecenter(value => value + 1); void load(canReachInternet); }} />
        {review ? (
          <SOSReview
            key={review.category.key + ':' + (review.problem?.key ?? '')}
            params={{ homeCategory: review.category.key, homeProblem: review.problem?.key }}
            home={{ bottom: sheetBottom, offline, mapLocation: where, onBack: closeReview, onChange: changeReview, onBusyChange: setReviewBusy }}
          />
        ) : (
          <EmergencySheet bottom={sheetBottom} height={sheetHeight} state={state} collapsed={collapsed}
            reduced={reduced} tileEntrance={tileEntrance} onCollapse={setCollapsed} onState={setState} onReport={report}>
            <ActiveReporterSos online={canReachInternet} />
            <RecoveredSmsReceipt online={canReachInternet} />
          </EmergencySheet>
        )}
      </>)}
      {showActivity && <HomeActivity reduced={reduced} />}
      <HomeNavigation selected={showActivity ? "activity" : "home"} bottom={navBottom} reduced={reduced} onSelect={selectTab} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' } });
