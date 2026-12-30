import { coordinatesText } from '../../app/services/placeName';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ActiveReporterSos from '../ActiveReporterSos';
import ReporterTracking, { type ReporterTrack } from '../ReporterTracking';
import { CitizenAlerts } from '../alerts/CitizenAlerts';
import { EmergencySheet, emergencySheetHeight, type EmergencySheetState } from '../home/EmergencySheet';
import { toolbarLayout } from './toolbarLayout';
import { HomeNavigation, HomeToolbar, type HomeTab } from '../home/HomeControls';
import { HomeDrawerTabs, homeDrawerTabHeight, type HomeDrawerTab } from '../home/HomeDrawerTabs';
import { HomeTabPane } from '../home/HomeTabPane';
import { ProfileTab } from '../profile/ProfileTab';
import { LiveLocationSheet } from '../profile/LiveLocationSheet';
import { ownShareKey } from '../LiveLocationPublisher';
import ApiClient from '../../app/services/api/client';
import { LiveLocationService, setLocationSharingPaused } from '../../app/services/api/liveLocation';
import { HomeMap } from '../home/HomeMap';
import { HomeActivity } from '../home/HomeActivity';
import { ServiceDirections } from '../services/ServiceDirections';
import { useNearbyDestination } from '../services/useNearbyDestination';
import { ServiceDirectory } from '../services/ServiceDirectoryPanel';
import { SOSReview } from '../reporting/SOSReview';
import { useHomeTileEntrance } from '../home/useHomeTileEntrance';
import { useReportViewport } from '../home/useReportViewport';
import { findHomeCategory, findHomeReport, homeCategories, type HomeCategory, type HomeProblem } from '../../app/data/homeEmergencies';
import { EMERGENCY_TYPES, getBackendCodeForEmergency, getEmergencyTypeById, type EmergencyTypeId } from '../../app/data/emergencyData';
import { getIncidentType } from '../../app/utils/smsEncoder';
import type { SOSStatusResponse } from '../../app/services/api/types';
import type { ActiveReporterReport } from '../../app/services/api/sos.service';
import type { HomeMapState, TrackingMapState } from '../../app/services/homeMapHtml';
import { useNetworkStatus } from '../../app/hooks/useNetworkStatus';
import { GuardiansService } from '../../app/services/api/guardians.service';
import { OrganizationsService } from '../../app/services/api/organization.service';
import { useForegroundLocation } from '../../app/hooks/useForegroundLocation';
import { discardGuestReview, readGuestReview, takeGuestReview, type GuestReviewDraft } from '../../app/services/guestReviewDraft';
import { locationAccuracyContext } from '../../app/services/devicePosition';
import { usePositionPlace } from '../../app/hooks/usePositionLabel';

const idle: EmergencySheetState = { kind: 'idle' };

function linkedTab(tab?: string): HomeTab {
  if (tab === 'activity' || tab === 'services' || tab === 'profile') return tab;
  if (__DEV__ && tab === 'services-demo') return 'services';
  if (__DEV__ && tab === 'profile-demo') return 'profile';
  return 'home';
}

export function HomeExperience({ guest = false, startInServices = false, legacyEntry }: {
  guest?: boolean;
  startInServices?: boolean;
  legacyEntry?: 'category' | 'review';
}) {
  const router = useRouter();
  const focused = useIsFocused();
  const { tab, reportLink, reference, type, subtype, delivery, resumeGuestDraft } =
    useLocalSearchParams<{ tab?: string; reportLink?: string; reference?: string; type?: string; subtype?: string; delivery?: string; resumeGuestDraft?: string }>();
  const legacyType = typeof type === 'string' && getEmergencyTypeById(type as EmergencyTypeId) ? type as EmergencyTypeId : undefined;
  const legacyCode = legacyType ? getBackendCodeForEmergency(legacyType, subtype) : undefined;
  const legacyCategory = findHomeCategory(type) ?? homeCategories.find(category => category.code === legacyCode)
    ?? homeCategories.find(category => category.type === legacyType)
    ?? (legacyType ? homeCategories.find(category => category.key === 'other') : undefined);
  const firstTab = startInServices ? 'services' : guest ? 'home' : linkedTab(tab);
  const hasReportLink = !guest && reportLink === '1';
  const servicesDemo = __DEV__ && tab === 'services-demo';
  const { height, keyboardShown, onLayout } = useReportViewport();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const tileEntrance = useHomeTileEntrance(reduced);
  const { canReachInternet } = useNetworkStatus();
  const { location, fix, locating, denied: locationDenied, refreshLocation } = useForegroundLocation(focused);
  const placeName = usePositionPlace(location);
  const where = useMemo(() => location && placeName ? {
    ...location, ...placeName, accuracy: location.accuracyM,
  } : null, [location, placeName]);
  const [manualOffline, setManualOffline] = useState(false);
  const changeConnectionMode = useCallback((nextOffline: boolean) => {
    setLocationSharingPaused(nextOffline);
    setManualOffline(nextOffline);
  }, []);
  useEffect(() => {
    if (!focused || guest) return;
    setLocationSharingPaused(manualOffline);
    return () => setLocationSharingPaused(false);
  }, [focused, guest, manualOffline]);
  const [state, setState] = useState<EmergencySheetState>(() => legacyEntry && legacyCategory ? { kind: 'category', category: legacyCategory } : idle);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const profileDemo = __DEV__ && tab === 'profile-demo';
  const [activeTab, setActiveTab] = useState<HomeTab>(firstTab);
  const [visited, setVisited] = useState<ReadonlySet<HomeTab>>(() => new Set(['home', firstTab]));
  const showTab = useCallback((next: HomeTab) => {
    setVisited(previous => previous.has(next) ? previous : new Set([...previous, next]));
    setActiveTab(next);
  }, []);
  const resumeDirections = useCallback(() => showTab('services'), [showTab]);
  const persistDirections = !guest && !servicesDemo;
  const { destination, selectDestination, cancelRestore } = useNearbyDestination(
    persistDirections && !legacyEntry && !hasReportLink && (!tab || tab === 'services'),
    persistDirections,
    resumeDirections,
  );
  const [directionsMap, setDirectionsMap] = useState<HomeMapState | null>(null);
  const showsMapOverlay = activeTab !== 'home' && !destination;
  const closeDirections = useCallback(() => {
    selectDestination(null);
    setDirectionsMap(null);
  }, [selectDestination]);
  const [review, setReview] = useState<{ category: HomeCategory; problem?: HomeProblem; legacy?: boolean; draft?: GuestReviewDraft } | null>(() =>
    legacyEntry === 'review' ? { category: legacyCategory ?? homeCategories[0], legacy: true } : null);
  useEffect(() => {
    if (!focused || review || (guest && startInServices)) return;
    if (!guest && typeof resumeGuestDraft !== 'string') return;
    const draft = guest ? readGuestReview() : takeGuestReview(resumeGuestDraft ?? '');
    if (!guest) router.setParams({ resumeGuestDraft: undefined });
    if (!draft) return;
    const category = findHomeCategory(draft.category);
    if (!category) return;
    const problem = findHomeReport(category.key, draft.problem)?.problem;
    showTab('home');
    setReview({ category, problem, draft });
  }, [focused, guest, resumeGuestDraft, review, router, showTab, startInServices]);
  const [reviewHeight, setReviewHeight] = useState(487);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [tracking, setTracking] = useState<ReporterTrack | null>(null);
  const [sharingSheet, setSharingSheet] = useState<{ reference?: string } | null>(null);
  const shareSession = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const ownShare = useQuery({ queryKey: ownShareKey(shareSession), queryFn: LiveLocationService.mine, enabled: false });
  const [trackingMap, setTrackingMap] = useState<TrackingMapState | null>(null);
  const [trackingHeight, setTrackingHeight] = useState(340);
  const [drawerTab, setDrawerTab] = useState<HomeDrawerTab | null>(null);
  const [tabDrawerCollapsed, setTabDrawerCollapsed] = useState(false);
  const drawerTabsOpen = drawerTab !== null && activeTab === 'home' && !tracking && !review && !hasReportLink;
  const alertsVisible = drawerTabsOpen && drawerTab === 'alerts' && focused;
  const closeAlerts = useCallback(() => setDrawerTab(null), []);

  function selectDrawerTab(tab: HomeDrawerTab) {
    if (tab === 'alerts') Keyboard.dismiss();
    setTabDrawerCollapsed(false);
    setDrawerTab(tab);
  }

  function toggleAlerts() {
    if (alertsVisible) closeAlerts();
    else selectDrawerTab('alerts');
  }

  useEffect(() => {
    if (tab && !guest) showTab(linkedTab(tab));
  }, [guest, showTab, tab]);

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
    closeAlerts();
    closeTracking();
  }, [closeAlerts, closeTracking]);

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
  const clearGuestReturn = useCallback(() => {
    if (guest) discardGuestReview();
  }, [guest]);
  const closeReview = useCallback(() => {
    clearGuestReturn();
    setReview(null);
    setState(current => current.kind === 'category' ? current : idle);
  }, [clearGuestReturn]);
  const changeReview = useCallback(() => {
    clearGuestReturn();
    setReview(null);
    setState(current => current.kind === 'category' ? current : { kind: 'search' });
  }, [clearGuestReturn]);
  const [guardian, setGuardian] = useState(false);
  const [organization, setOrganization] = useState(false);

  useFocusEffect(useCallback(() => {
    if (guest || !canReachInternet) return;
    let live = true;
    void GuardiansService.getMyProfile().then(profile => {
      if (live) setGuardian(profile.is_approved === true);
    }).catch(() => { if (live) setGuardian(false); });
    void OrganizationsService.getAbilities().then(result => {
      if (live) setOrganization(result.can_receive_alerts === true);
    }).catch(() => { if (live) setOrganization(false); });
    return () => { live = false; };
  }, [canReachInternet, guest]));

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (alertsVisible) return false;
      if (destination) { closeDirections(); return true; }
      if (tracking || review) return false;
      if (hasReportLink) { closeReportLink(); return true; }
      if (showsMapOverlay) { showTab('home'); return true; }
      if (state.kind === 'idle') {
        if (drawerTabsOpen) closeAlerts();
        return drawerTabsOpen;
      }
      Keyboard.dismiss();
      setState(idle);
      return true;
    });
    return () => subscription.remove();
  }, [alertsVisible, closeAlerts, closeDirections, closeReportLink, destination, drawerTabsOpen, hasReportLink, review, showTab, showsMapOverlay, state.kind, tracking]));

  const offline = manualOffline || !canReachInternet;
  const navBottom = Math.max(22, insets.bottom + 8);
  const editingHome = keyboardShown && activeTab === 'home' && !tracking;
  const sheetBottom = editingHome ? 10 : navBottom + 74;
  const requestedHeight = emergencySheetHeight(drawerTabsOpen ? idle : state);
  const { top, compact, sheetHeight } = toolbarLayout(
    height, insets.top, sheetBottom, review ? reviewHeight : requestedHeight, editingHome,
  );
  const mapControlsFit = !review || reviewHeight <= sheetHeight;
  const sheetCollapsed = drawerTabsOpen ? tabDrawerCollapsed : collapsed;

  function changeDrawerCollapse(next: boolean) {
    if (!drawerTabsOpen) setCollapsed(next);
    else if (drawerTab === 'alerts' && next) closeAlerts();
    else setTabDrawerCollapsed(next);
  }
  const latitude = where?.latitude;
  const longitude = where?.longitude;
  const collapsedHeight = drawerTabsOpen ? homeDrawerTabHeight : 40;
  const mapState = useMemo(() => ({
    point: tracking ? trackingMap?.point ?? null :
      latitude === undefined || longitude === undefined ? null : { lat: latitude, lng: longitude },
    tracking: tracking ? trackingMap ?? { reference: tracking.reference, point: null, guardian: null, route: [] } : null,
    bottom: tracking ? trackingHeight : sheetBottom + (review ? reviewHeight : sheetCollapsed ? collapsedHeight : sheetHeight),
    recenter,
    activity: showsMapOverlay,
    reducedMotion: reduced,
  }), [sheetCollapsed, collapsedHeight, latitude, longitude, recenter, reduced, review, reviewHeight, sheetBottom, sheetHeight, showsMapOverlay, tracking, trackingHeight, trackingMap]);
  const place = where ? where.address || coordinatesText(where.latitude, where.longitude) : locating ? 'Finding your location' : 'Location unavailable';
  const accuracy = fix ? locationAccuracyContext(fix, fix.kind === 'last_known') : 'Kathmandu map';

  function selectTab(tab: HomeTab) {
    if (reviewBusy) return;
    cancelRestore();
    if (guest && tab === 'profile') {
      if (router.canGoBack()) router.back();
      else router.replace('/(auth)/sign-up');
      return;
    }
    clearGuestReturn();
    setReview(null);
    closeAlerts();
    if (tab === 'home' && activeTab === 'home') {
      setState(idle);
      setCollapsed(false);
    }
    showTab(tab);
  }

  function report(category: HomeCategory, problem?: HomeProblem) {
    Keyboard.dismiss();
    closeDirections();
    closeAlerts();
    setCollapsed(false);
    setReviewHeight(487);
    setReview({ category, problem });
  }

  return (
    <View style={styles.screen} onLayout={onLayout}>
      <StatusBar style="dark" />
      <View style={styles.main} importantForAccessibility={sharingSheet ? 'no-hide-descendants' : 'auto'}>
        <HomeMap state={destination ? directionsMap ?? mapState : mapState} keepLocationActive={activeTab === 'services'} />
        <HomeTabPane name="home" active={activeTab === 'home'} reduced={reduced}>
          <HomeToolbar top={top} compact={compact} location={place} accuracy={accuracy} offline={offline} onMode={guest ? undefined : changeConnectionMode}
            reduced={reduced} canAlert={!review && !tracking && !hasReportLink} onAlerts={guest ? undefined : toggleAlerts} alertsExpanded={alertsVisible}
            showMapButtons={!editingHome && mapControlsFit} showRecenter={!!review || state.kind !== 'search'}
            onRecenter={() => { setRecenter(value => value + 1); refreshLocation(); }} />
          {!tracking && hasReportLink && <ActiveReporterSos bottom={navBottom} online={!offline}
            requested={typeof reference === 'string' ? reference : ''} onFound={openLinkedTracking} onClose={closeReportLink} />}
          {!tracking && !hasReportLink && (review ? (
            <SOSReview
              key={review.category.key + ':' + (review.problem?.key ?? '')}
              restoredDraft={review.draft}
              params={{ homeCategory: review.category.key, homeProblem: review.problem?.key, delivery: review.legacy ? delivery : undefined,
                type: review.legacy ? legacyType : undefined, subtype: review.legacy ? subtype : undefined }}
              guest={guest}
              home={{ bottom: sheetBottom, offline, onHeightChange: setReviewHeight, onBack: closeReview, onChange: changeReview, onBusyChange: setReviewBusy, onTrack: startTracking }}
            />
          ) : (
            <EmergencySheet bottom={sheetBottom} height={sheetHeight} state={state} collapsed={sheetCollapsed}
              reduced={reduced} tileEntrance={tileEntrance} categoryQuery={categoryQuery}
              onCategoryQuery={setCategoryQuery} onCollapse={changeDrawerCollapse}
              alertsSelected={drawerTabsOpen && drawerTab === 'alerts'}
              tabs={drawerTabsOpen && drawerTab ? (
                <HomeDrawerTabs selected={drawerTab} onSelect={selectDrawerTab} onClose={closeAlerts} />
              ) : undefined}
              alerts={<CitizenAlerts visible={alertsVisible} open={drawerTabsOpen} focused={focused} online={!offline}
                reduced={reduced} onClose={closeAlerts} onTrack={resumeTracking}
                onGuardian={guardian ? () => router.push('/(online)/guardian-incidents') : undefined}
                onOrganization={organization ? () => router.push('/(online)/organization-alerts') : undefined} />}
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
            reduced={reduced} animateEntrance={false} location={servicesDemo ? null : location} locating={!servicesDemo && locating}
            locationDenied={!servicesDemo && locationDenied} onRefreshLocation={refreshLocation}
            demo={servicesDemo} offline={manualOffline} onDirections={selectDestination}
            sharing={ownShare.data?.share?.active} onShare={!guest && !servicesDemo ? () => setSharingSheet({}) : undefined}
            onEmergency={() => {
              setState(idle);
              setCollapsed(false);
              selectTab('home');
            }} />
        </HomeTabPane>}
        {visited.has('profile') && <HomeTabPane name="profile" active={activeTab === 'profile'} reduced={reduced}>
          <ProfileTab top={Math.max(60, insets.top + 18)} bottom={navBottom + 108}
            active={activeTab === 'profile'} animateEntrance={false} reduced={reduced} location={where} offline={offline} demo={profileDemo}
            onRefreshLocation={refreshLocation}
            onOpenAccount={() => router.push('/(online)/account-details')}
            onSignOut={() => router.push({ pathname: '/(online)/account-details', params: { action: 'sign-out' } })} />
        </HomeTabPane>}
        {destination && <ServiceDirections place={destination} offline={manualOffline} reduced={reduced}
          onBack={closeDirections} onMapChange={setDirectionsMap} toolbarTop={top} />}
        {tracking ? <ReporterTracking key={tracking.reference} {...tracking}
          onDone={closeTracking} onReturnHome={returnHomeAfterTracking}
          sharingOpen={!!sharingSheet} onShare={() => setSharingSheet({ reference: tracking.reference })} onMapChange={setTrackingMap} onSheetHeight={setTrackingHeight} /> :
          !editingHome && !destination && !hasReportLink && <HomeNavigation guest={guest} selected={activeTab} bottom={navBottom} reduced={reduced} onSelect={selectTab} />}

      </View>
      {sharingSheet && <LiveLocationSheet reference={sharingSheet.reference} offline={offline}
        onClose={() => setSharingSheet(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
  main: { flex: 1 },
});
