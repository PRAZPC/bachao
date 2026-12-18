import { coordinatesText } from '../services/placeName';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ActiveReporterSos from '../../components/ActiveReporterSos';
import ReporterTracking, { type ReporterTrack } from '../../components/ReporterTracking';
import { CitizenAlerts } from '../../components/alerts/CitizenAlerts';
import { EmergencySheet, emergencySheetHeight, type EmergencySheetState } from '../../components/home/EmergencySheet';
import { HomeNavigation, HomeToolbar, type HomeTab } from '../../components/home/HomeControls';
import { HomeTabPane } from '../../components/home/HomeTabPane';
import { ProfileTab } from '../../components/profile/ProfileTab';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeActivity } from '../../components/home/HomeActivity';
import { ServiceDirections } from '../../components/services/ServiceDirections';
import type { DirectoryPlace } from '../../components/services/serviceDirectory';
import { ServiceDirectory } from '../../components/services/ServiceDirectoryPanel';
import { useServiceLocation } from '../../components/services/useServiceLocation';
import { SOSReview } from '../../components/reporting/SOSReview';
import { useHomeTileEntrance } from '../../components/home/useHomeTileEntrance';
import { useReportViewport } from '../../components/home/useReportViewport';
import { type HomeCategory, type HomeProblem } from '../data/homeEmergencies';
import { EMERGENCY_TYPES } from '../data/emergencyData';
import { getIncidentType } from '../utils/smsEncoder';
import type { SOSStatusResponse } from '../services/api/types';
import type { ActiveReporterReport } from '../services/api/sos.service';
import type { HomeMapState, TrackingMapState } from '../services/homeMapHtml';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { GuardiansService } from '../services/api/guardians.service';
import { OrganizationsService } from '../services/api/organization.service';
import { LocationService, type CachedLocation } from '../services/locationService';

const idle: EmergencySheetState = { kind: 'idle' };

function linkedTab(tab?: string): HomeTab {
  if (tab === 'activity' || tab === 'services' || tab === 'profile') return tab;
  if (__DEV__ && tab === 'services-demo') return 'services';
  if (__DEV__ && tab === 'profile-demo') return 'profile';
  return 'home';
}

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
  const focused = useIsFocused();
  const { tab, reportLink, reference } = useLocalSearchParams<{ tab?: string; reportLink?: string; reference?: string }>();
  const hasReportLink = reportLink === '1';
  const servicesDemo = __DEV__ && tab === 'services-demo';
  const { height, keyboardShown, onLayout } = useReportViewport();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const tileEntrance = useHomeTileEntrance(reduced);
  const { canReachInternet } = useNetworkStatus();
  const { where, refreshing, load } = useHomeLocation();
  const [manualOffline, setManualOffline] = useState(false);
  const [state, setState] = useState<EmergencySheetState>(idle);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const profileDemo = __DEV__ && tab === 'profile-demo';
  const [activeTab, setActiveTab] = useState<HomeTab>(() => linkedTab(tab));
  const [visited, setVisited] = useState<ReadonlySet<HomeTab>>(() => new Set(['home', linkedTab(tab)]));
  const [destination, setDestination] = useState<DirectoryPlace | null>(null);
  const [directionsMap, setDirectionsMap] = useState<HomeMapState | null>(null);
  const showsMapOverlay = activeTab !== 'home' && !destination;
  const closeDirections = useCallback(() => {
    setDestination(null);
    setDirectionsMap(null);
  }, []);
  const directory = useServiceLocation(activeTab === 'services' && !servicesDemo);
  const [review, setReview] = useState<{ category: HomeCategory; problem?: HomeProblem } | null>(null);
  const [reviewHeight, setReviewHeight] = useState(487);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [tracking, setTracking] = useState<ReporterTrack | null>(null);
  const [trackingMap, setTrackingMap] = useState<TrackingMapState | null>(null);
  const [trackingHeight, setTrackingHeight] = useState(340);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const showTab = useCallback((next: HomeTab) => {
    setVisited(previous => previous.has(next) ? previous : new Set([...previous, next]));
    setActiveTab(next);
  }, []);

  useEffect(() => {
    if (tab) showTab(linkedTab(tab));
  }, [showTab, tab]);

  const startTracking = useCallback((next: ReporterTrack) => {
    closeDirections();
    setReview(null);
    showTab('home');
    setTrackingMap(null);
    setTrackingHeight(340);
    setTracking(next);
  }, [closeDirections, showTab]);
  const closeTracking = useCallback(() => {
    setTracking(null);
    setTrackingMap(null);
    showTab('home');
  }, [showTab]);
  const returnHomeAfterTracking = useCallback(() => {
    setAlertsOpen(false);
    closeTracking();
  }, [closeTracking]);

  const resumeTracking = useCallback((report: Pick<ActiveReporterReport, 'type' | 'reference'>,
    initialStatus?: SOSStatusResponse,
  ) => {
    const emergency = EMERGENCY_TYPES.find(item => getIncidentType(item.backendCode).apiType === report.type);
    startTracking({
      reference: report.reference,
      kindText: report.type,
      emergencyNumber: emergency?.emergencyNumber ?? '112',
      initialStatus,
    });
  }, [startTracking]);

  const closeReportLink = useCallback(() => {
    router.setParams({ reportLink: undefined, reference: undefined });
  }, [router]);
  const openLinkedTracking = useCallback((report: ActiveReporterReport, status: SOSStatusResponse) => {
    closeReportLink();
    resumeTracking(report, status);
  }, [closeReportLink, resumeTracking]);
  const closeReview = useCallback(() => {
    setReview(null);
    setState(current => current.kind === 'category' ? current : idle);
  }, []);
  const changeReview = useCallback(() => {
    setReview(null);
    setState(current => current.kind === 'category' ? current : { kind: 'search' });
  }, []);
  const [guardian, setGuardian] = useState(false);
  const [organization, setOrganization] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!canReachInternet) return;
    let live = true;
    void GuardiansService.getMyProfile().then(profile => {
      if (live) setGuardian(profile.is_approved === true);
    }).catch(() => { if (live) setGuardian(false); });
    void OrganizationsService.getAbilities().then(result => {
      if (live) setOrganization(result.can_receive_alerts === true);
    }).catch(() => { if (live) setOrganization(false); });
    return () => { live = false; };
  }, [canReachInternet]));

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (alertsOpen && !tracking) return false;
      if (destination) { closeDirections(); return true; }
      if (tracking || review) return false;
      if (hasReportLink) { closeReportLink(); return true; }
      if (showsMapOverlay) { showTab('home'); return true; }
      if (state.kind === 'idle') return false;
      Keyboard.dismiss();
      setState(idle);
      return true;
    });
    return () => subscription.remove();
  }, [alertsOpen, closeDirections, closeReportLink, destination, hasReportLink, review, showTab, showsMapOverlay, state.kind, tracking]));

  const offline = manualOffline || !canReachInternet;
  const top = Math.max(58, insets.top + 12);
  const navBottom = Math.max(22, insets.bottom + 8);
  const editingHome = keyboardShown && activeTab === 'home' && !tracking;
  const sheetBottom = editingHome ? 10 : navBottom + 74;
  const availableHeight = height - sheetBottom - top - (editingHome ? 76 : 50);
  const sheetHeight = Math.min(emergencySheetHeight(state), Math.max(0, availableHeight));
  const latitude = where?.latitude;
  const longitude = where?.longitude;
  const mapState = useMemo(() => ({
    point: tracking ? trackingMap?.point ?? null :
      latitude === undefined || longitude === undefined ? null : { lat: latitude, lng: longitude },
    tracking: tracking ? trackingMap ?? { reference: tracking.reference, point: null, guardian: null, route: [] } : null,
    bottom: tracking ? trackingHeight : sheetBottom + (review ? reviewHeight : collapsed ? 40 : sheetHeight),
    recenter,
    activity: showsMapOverlay,
    reducedMotion: reduced,
  }), [collapsed, latitude, longitude, recenter, reduced, review, reviewHeight, sheetBottom, sheetHeight, showsMapOverlay, tracking, trackingHeight, trackingMap]);
  const place = where ? where.address || coordinatesText(where.latitude, where.longitude) : refreshing ? 'Finding your location' : 'Location unavailable';
  const positionStatus = where && Date.now() - where.timestamp > 60_000 ? 'Last known'
    : where && where.accuracy > 50 ? 'Approximate' : 'Current position';
  const accuracy = where && Number.isFinite(where.accuracy) && where.accuracy > 0
    ? positionStatus + ' · ±' + Math.round(where.accuracy) + ' m'
    : where ? positionStatus + ' · Accuracy unavailable' : 'Kathmandu map';

  function selectTab(tab: HomeTab) {
    if (reviewBusy) return;
    setReview(null);
    if (tab === 'home' && activeTab === 'home') {
      setState(idle);
      setCollapsed(false);
    }
    showTab(tab);
  }

  function report(category: HomeCategory, problem?: HomeProblem) {
    Keyboard.dismiss();
    setCollapsed(false);
    setReviewHeight(487);
    setReview({ category, problem });
  }

  const alertsVisible = alertsOpen && !tracking && focused;

  return (
    <View style={styles.screen} onLayout={onLayout}>
      <StatusBar style="dark" />
      <View style={styles.main} pointerEvents={alertsVisible ? 'none' : 'auto'} accessibilityElementsHidden={alertsVisible}
        importantForAccessibility={alertsVisible ? 'no-hide-descendants' : 'auto'}>
        <HomeMap state={destination ? directionsMap ?? mapState : mapState} keepLocationActive={activeTab === 'services'} />
        <HomeTabPane name="home" active={activeTab === 'home'} reduced={reduced}>
          <HomeToolbar top={top} location={place} accuracy={accuracy} offline={offline} onMode={setManualOffline}
            reduced={reduced} canAlert={!review && !tracking && !hasReportLink} onAlerts={() => setAlertsOpen(true)}
            showMapButtons={!editingHome} showRecenter={!!review || state.kind !== 'search'}
            onRecenter={() => { setRecenter(value => value + 1); void load(canReachInternet); }} />
          {!tracking && hasReportLink && <ActiveReporterSos bottom={navBottom} online={!offline}
            requested={typeof reference === 'string' ? reference : ''} onFound={openLinkedTracking} onClose={closeReportLink} />}
          {!tracking && !hasReportLink && (review ? (
            <SOSReview
              key={review.category.key + ':' + (review.problem?.key ?? '')}
              params={{ homeCategory: review.category.key, homeProblem: review.problem?.key }}
              home={{ bottom: sheetBottom, offline, onHeightChange: setReviewHeight, onBack: closeReview, onChange: changeReview, onBusyChange: setReviewBusy, onTrack: startTracking }}
            />
          ) : (
            <EmergencySheet bottom={sheetBottom} height={sheetHeight} state={state} collapsed={collapsed}
              reduced={reduced} tileEntrance={tileEntrance} categoryQuery={categoryQuery}
              onCategoryQuery={setCategoryQuery} onCollapse={setCollapsed}
              onState={next => {
                if (next.kind === 'category') setCategoryQuery('');
                setState(next);
              }} onReport={report} />
          ))}
        </HomeTabPane>
        {visited.has('activity') && <HomeTabPane name="activity" active={activeTab === 'activity'} reduced={reduced}>
          <HomeActivity active={activeTab === 'activity'} offline={offline} animateEntrance={false} reduced={reduced} />
        </HomeTabPane>}
        {visited.has('services') && <HomeTabPane name="services" active={activeTab === 'services' && !destination} reduced={reduced}>
          <ServiceDirectory top={Math.max(60, insets.top + 18)} bottom={navBottom + 108}
            reduced={reduced} animateEntrance={false} location={directory.location} locating={directory.locating}
            locationDenied={directory.denied} onRefreshLocation={directory.refreshLocation}
            demo={servicesDemo} offline={manualOffline} onDirections={setDestination} onEmergency={() => {
              setState(idle);
              setCollapsed(false);
              selectTab('home');
            }} />
        </HomeTabPane>}
        {visited.has('profile') && <HomeTabPane name="profile" active={activeTab === 'profile'} reduced={reduced}>
          <ProfileTab top={Math.max(60, insets.top + 18)} bottom={navBottom + 108}
            active={activeTab === 'profile'} animateEntrance={false} reduced={reduced} location={where} offline={offline} demo={profileDemo}
            onRefreshLocation={() => { void load(true); }}
            onOpenAccount={() => router.push('/(online)/account-details')}
            onSignOut={() => router.push({ pathname: '/(online)/account-details', params: { action: 'sign-out' } })} />
        </HomeTabPane>}
        {destination && <ServiceDirections place={destination} offline={manualOffline} reduced={reduced}
          onBack={closeDirections} onMapChange={setDirectionsMap} toolbarTop={top} />}
        {tracking ? <ReporterTracking key={tracking.reference} {...tracking}
          onDone={closeTracking} onReturnHome={returnHomeAfterTracking} onMapChange={setTrackingMap} onSheetHeight={setTrackingHeight} /> :
          !editingHome && !destination && !hasReportLink && <HomeNavigation selected={activeTab} bottom={navBottom} reduced={reduced} onSelect={selectTab} />}
      </View>
      <CitizenAlerts open={alertsOpen} visible={alertsVisible} online={!offline}
        bottom={sheetBottom} reduced={reduced} onClose={() => setAlertsOpen(false)} onTrack={resumeTracking}
        onGuardian={guardian ? () => router.push('/(online)/guardian-incidents') : undefined}
        onOrganization={organization ? () => router.push('/(online)/organization-alerts') : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
  main: { flex: 1 },
});
