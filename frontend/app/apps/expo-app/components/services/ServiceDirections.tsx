import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import { usePositionLabel } from '../../app/hooks/usePositionLabel';
import { useNetworkStatus } from '../../app/hooks/useNetworkStatus';
import { LocationService, type SOSFix } from '../../app/services/locationService';
import { navigationUrl } from '../../app/services/navigationLink';
import { HomeIcon, type HomeIconName } from '../home/HomeIcon';
import { HomeToolbar } from '../home/HomeControls';
import { HomeMap } from '../home/HomeMap';
import type { HomeMapState } from '../../app/services/homeMapHtml';
import { ReportSheet, TrackingDrawer } from '../reporting/ReportSheet';
import type { DirectoryPlace } from './serviceDirectory';
import { getServiceRoute, type ServiceRoute } from './serviceDirections';

type OriginResult =
  | { kind: 'finding' | 'denied' | 'no-position' }
  | { kind: 'located'; fix: SOSFix };

const emptyRoute: ServiceRoute['points'] = [];
const notices = {
  finding: 'Finding your location…',
  routing: 'Finding a route…',
  denied: 'Location is off. We can’t draw a route from you.',
  'no-position': 'We couldn’t find your location. The destination is still shown.',
  offline: 'You’re offline. Route calculation needs a connection.',
  unavailable: 'We can’t draw a route right now. The destination is still shown.',
};

export function ServiceDirections({ place, offline, reduced, onBack, onCall, onEmergency, onMapChange, toolbarTop }: {
  place: DirectoryPlace;
  offline: boolean;
  reduced: boolean;
  onBack: () => void;
  onCall?: (phone: string) => void;
  onEmergency?: () => void;
  onMapChange?: (map: HomeMapState) => void;
  toolbarTop?: number;
}) {
  const insets = useSafeAreaInsets();
  const { canReachInternet, isChecking } = useNetworkStatus();
  const [manualOffline, setManualOffline] = useState(offline);
  const [recenter, setRecenter] = useState(0);
  const connected = canReachInternet && !manualOffline;
  const [attempt, setAttempt] = useState(0);
  const [routeAttempt, setRouteAttempt] = useState(0);
  const [position, setPosition] = useState<OriginResult>({ kind: 'finding' });
  const [resolvedRoute, setResolvedRoute] = useState<{ origin: SOSFix; route: ServiceRoute | null } | null>(null);
  const [sheetHeight, setSheetHeight] = useState(300);
  const [linkError, setLinkError] = useState('');
  const retry = () => setAttempt(value => value + 1);

  useEffect(() => {
    let active = true;
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' || position.kind === 'finding') return;
      void Location.getForegroundPermissionsAsync().then(permission => {
        if (!active) return;
        if (!permission.granted) setPosition({ kind: 'denied' });
        else if (position.kind === 'denied' || position.kind === 'no-position') {
          setAttempt(value => value + 1);
        }
      }).catch(() => {
        if (active) setPosition({ kind: 'no-position' });
      });
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [position.kind]);

  useEffect(() => {
    let active = true;
    setPosition({ kind: 'finding' });
    setLinkError('');
    async function load() {
      try {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted && permission.canAskAgain && active) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!active) return;
        if (!permission.granted) {
          setPosition({ kind: 'denied' });
          return;
        }
        const fix = await LocationService.getLocationForSOS();
        if (!active) return;
        if (fix.kind === 'unavailable' || Date.now() - fix.timestamp > 15 * 60 * 1000) {
          setPosition({ kind: 'no-position' });
          return;
        }
        setPosition({ kind: 'located', fix });
      } catch {
        if (active) setPosition({ kind: 'no-position' });
      }
    }
    void load();
    return () => { active = false; };
  }, [attempt]);

  const origin = position.kind === 'located' ? position.fix : null;
  const originPlace = usePositionLabel(origin);
  useEffect(() => {
    setResolvedRoute(null);
    if (!origin || !connected || isChecking) return;
    let active = true;
    void getServiceRoute(origin, place).catch(() => null).then(route => {
      if (active) setResolvedRoute({ origin, route });
    });
    return () => { active = false; };
  }, [connected, isChecking, origin, place, routeAttempt]);

  const route = connected && resolvedRoute?.origin === origin ? resolvedRoute?.route ?? null : null;
  const phone = place.phone;
  const state = !connected ? 'offline' : position.kind !== 'located' ? position.kind :
    route ? 'ready' : resolvedRoute?.origin === origin ? 'unavailable' : 'routing';
  const bottom = Math.max(14, insets.bottom + 8);
  const mapState = useMemo(() => ({
    point: origin ? { lat: origin.latitude, lng: origin.longitude } : null,
    bottom: bottom + sheetHeight,
    activity: false,
    directions: {
      destination: { lat: place.latitude, lng: place.longitude },
      route: route?.points ?? emptyRoute,
    },
    recenter,
    reducedMotion: reduced,
  }), [bottom, origin, place.latitude, place.longitude, recenter, reduced, route, sheetHeight]);
  useEffect(() => { onMapChange?.(mapState); }, [mapState, onMapChange]);

  function openMaps() {
    const url = navigationUrl(place.latitude, place.longitude);
    if (url) void Linking.openURL(url).catch(() => setLinkError('Couldn’t open Maps. Try again.'));
  }

  function callService(number: string) {
    if (onCall) onCall(number);
    else void Linking.openURL('tel:' + number).catch(() => setLinkError('Couldn’t open the phone app.'));
  }

  function openSettings() {
    void Linking.openSettings().catch(() => {
      setLinkError('Couldn’t open settings. Open device settings to allow location access.');
    });
  }

  const originLabel = position.kind === 'finding' && state !== 'offline' ? 'Finding…' :
    originPlace ?? 'Location unavailable';
  const originAccuracy = origin?.accuracyM == null ? null : '±' + Math.round(origin.accuracyM) + ' m';
  const originContext = [origin?.kind === 'last_known' ? 'Last known' : originAccuracy && 'Approximate', originAccuracy]
    .filter(Boolean).join(' · ');
  const distance = route
    ? (route.distance_m < 1000 ? `${Math.round(route.distance_m)} m` : `${(route.distance_m / 1000).toFixed(1)} km`)
    : null;

  const toolbar = <HomeToolbar top={toolbarTop ?? Math.max(32, insets.top + 12)} location={originLabel}
    accuracy={originContext || 'Directions preview'}
    offline={!connected} onMode={setManualOffline} reduced={reduced}
    canAlert={false} showRecenter onRecenter={() => setRecenter(value => value + 1)} />;
  const details = (
    <>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to Services" onPress={onBack} style={styles.back}>
        <HomeIcon name="back" />
      </Pressable>
      <View style={styles.copy}>
        <Text style={styles.muted}>Directions to</Text>
        <Text accessibilityRole="header" style={styles.title}>{place.name}</Text>
      </View>
    </View>

    {state !== 'ready' && (
      <View style={[styles.notice, state === 'denied' && styles.denied]}>
        {(state === 'finding' || state === 'routing') ? <ActivityIndicator color="#6B4700" /> :
          <HomeIcon name={state === 'offline' ? 'signal' : 'warning'} color="#6B4700" />}
        <Text accessibilityLiveRegion="polite" style={styles.noticeText}>{notices[state]}</Text>
      </View>
    )}

    <View style={styles.details}>
      <View style={styles.cell}>
        <Text style={styles.muted}>From</Text>
        <Text style={styles.value}>{originLabel}</Text>
        {!!originContext && <Text style={styles.muted}>{originContext}</Text>}
      </View>
      <View style={[styles.cell, styles.destination]}>
        <Text style={styles.muted}>To</Text>
        <Text style={styles.value}>{place.name}</Text>
        {route ? <Text style={styles.muted}>{`${distance} · about ${route.minutes} min by car`}</Text> :
          state !== 'finding' && state !== 'routing' && <Text style={styles.muted}>Distance unavailable</Text>}
      </View>
    </View>

    {!!linkError && <Text accessibilityRole="alert" style={styles.linkError}>{linkError}</Text>}
    <View style={styles.actions}>
      {(state === 'finding' || state === 'routing') ? <RouteButton label="Cancel" onPress={onBack} /> :
        state === 'ready' ? <>
          <RouteButton primary label="Open in Maps" icon="directions" onPress={openMaps} />
          {phone && <RouteButton label="Call" icon="call" onPress={() => callService(phone)} />}
        </> : <>
          <RouteButton primary label={state === 'denied' ? 'Open settings' : 'Try again'}
            onPress={state === 'denied' ? openSettings :
              state === 'offline' ? () => setManualOffline(false) :
                state === 'unavailable' ? () => setRouteAttempt(value => value + 1) : retry} />
          {state !== 'offline' && <RouteButton label="Open in Maps" onPress={openMaps} />}
        </>}
    </View>

    {onEmergency && <Pressable accessibilityRole="button" accessibilityLabel="Open emergency reporting" onPress={onEmergency} style={styles.emergency}>
      <View style={styles.copy}>
        <Text style={styles.value}>In an emergency?</Text>
        <Text style={styles.muted}>Open emergency reporting</Text>
      </View>
      <HomeIcon name="next" />
    </Pressable>}
    </>
  );

  if (onMapChange) return (
    <>
      {toolbar}
      <TrackingDrawer bottom={bottom} reduced={reduced} onHeightChange={setSheetHeight} gripName="directions">
        {details}
      </TrackingDrawer>
    </>
  );

  return (
    <View style={styles.screen}>
      <HomeMap state={mapState} />
      {toolbar}
      <ReportSheet bottom={bottom} onGripPress={onBack} gripLabel="Back to Services">
        <ScrollView bounces={false} onLayout={event => setSheetHeight(Math.ceil(event.nativeEvent.layout.height) + 39)}>
          {details}
        </ScrollView>
      </ReportSheet>
    </View>
  );
}

function RouteButton({ label, primary, icon, onPress }: {
  label: string; primary?: boolean; icon?: HomeIconName; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.button, primary && styles.primary]}>
      {icon && <HomeIcon name={icon} color={primary ? '#fff' : authColors.ink} />}
      <Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  back: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 20, lineHeight: 24 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
  value: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 19 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 14, marginBottom: 10, backgroundColor: '#FDF1D8' },
  denied: { backgroundColor: '#FBE1DA' },
  noticeText: { flex: 1, color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 12.5 },
  details: { flexDirection: 'row', overflow: 'hidden', borderRadius: 22, borderColor: authColors.line,
    borderWidth: 1, backgroundColor: 'rgba(255,255,255,.72)', marginBottom: 10 },
  cell: { flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 14, gap: 3 },
  destination: { borderLeftWidth: 1, borderLeftColor: authColors.line },
  actions: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, minHeight: 58, borderRadius: 29, borderWidth: 1.5, borderColor: authColors.ink,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  primary: { flex: 1.1, backgroundColor: authColors.red, borderColor: authColors.red },
  buttonText: { fontFamily: authFonts.bold, fontSize: 14.5, color: authColors.ink, textAlign: 'center' },
  primaryText: { color: '#fff' },
  linkError: { color: authColors.red, fontFamily: authFonts.semibold, fontSize: 12.5, marginBottom: 10 },
  emergency: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: authColors.soft,
    borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10 },
});
