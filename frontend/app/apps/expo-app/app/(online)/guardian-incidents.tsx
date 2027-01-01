// Guardian alerts: lists open alerts and lets an approved guardian accept or decline them.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  AppState,
  Linking,
  TextInput,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ResponseDetailsEditor } from '../../components/guardian/ResponseDetailsEditor';
import { HomeIcon } from '../../components/home/HomeIcon';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, roleStatusText } from '../../components/profile/RoleStatusSheet';
import { GuardiansService } from '../services/api/guardians.service';
import type { ActiveIncident, GuardianProfile } from '../services/api/types';
import { LocationService } from '../services/locationService';
import { ApiClient } from '../services/api/client';
import { API_CONFIG } from '../config/api.config';
import { connectGuardianAlerts } from '../services/guardianSocket';
import { incidentPins } from '../services/mapHtml';
import { navigationUrl } from '../services/navigationLink';
import IncidentMap from '../../components/IncidentMap';
import type { GuardianSocketState } from '../services/guardianSocket';
import {
  createActionClock,
  describeRespondError,
  distanceKm,
  minutesAgo,
  parseArrivalMinutes,
  sortIncidents,
  startPositionSharing,
  startRepeating,
  toMyAlert,
  myAlertRoute,
  myAlertRouteText,
} from '../services/guardianIncidents';
import type { MyAlert } from '../services/guardianIncidents';
import {
  GuardianOutcome, GuardianResponseButton, GuardianResponseSheet, GuardianStages, type GuardianEnd,
} from '../../components/guardian/GuardianResponseSheet';
import { authColors, authFonts } from '../config/authTheme';
import { homeCategories } from '../data/homeEmergencies';
import { getIncidentType } from '../utils/smsEncoder';
import { homeMapDefault } from '../services/homeMapHtml';

type Gate = 'loading' | 'guardian' | 'not_guardian' | 'error';
type Notice = { kind: 'ok' | 'error'; text: string } | null;

export default function GuardianIncidentsScreen() {
  const router = useRouter();
  const { incident } = useLocalSearchParams<{ incident?: string }>();
  const openedIncoming = React.useRef<string | null>(null);
  const [gate, setGate] = useState<Gate>('loading');
  const [profile, setProfile] = useState<GuardianProfile | null>(null);
  const [incidents, setIncidents] = useState<ActiveIncident[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [listReady, setListReady] = useState(false);
  const [hiddenIncidents, setHiddenIncidents] = useState<number[]>([]);
  const [myAlert, setMyAlert] = useState<MyAlert | null>(null);
  const currentAlert = React.useRef<MyAlert | null>(null);
  const safeIncident = React.useRef<number | null>(null);
  const refreshSequence = React.useRef(0);
  const selectedAlert = React.useRef<number | null>(null);
  const sendingResponse = React.useRef(false);
  const needsAvailabilityRefresh = React.useRef(false);

  const updateMyAlert = useCallback((alert: MyAlert | null) => {
    if (alert?.id !== currentAlert.current?.id) safeIncident.current = null;
    currentAlert.current = alert;
    setMyAlert(alert);
  }, []);
  const [arrivalText, setArrivalText] = useState('10');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [myPos, setMyPos] = useState<{ lat: number; lng: number } | null>(null);
  const [actions] = useState(createActionClock);
  const [live, setLive] = useState<GuardianSocketState>('offline');
  const [reviewing, setReviewing] = useState(false);
  const [showResponse, setShowResponse] = useState(false);
  const [closing, setClosing] = useState(false);
  const [outcome, setOutcome] = useState<GuardianEnd | null>(null);

  const clearReview = useCallback(() => {
    selectedAlert.current = null;
    setReviewing(false);
  }, []);

  const loadProfile = useCallback(async () => {
    setGate('loading');
    try {
      const p = await GuardiansService.getMyProfile();
      setProfile(p);
      setGate('guardian');
    } catch (e: any) {
      setGate(e?.statusCode === 404 ? 'not_guardian' : 'error');
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const approved = gate === 'guardian' && !!profile?.is_approved;
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    const actionStillCurrent = actions.snapshot();
    const stillCurrent = () => sequence === refreshSequence.current && actionStillCurrent();

    try {
      const mine = await GuardiansService.getMyAlert();
      if (stillCurrent()) {
        const next = toMyAlert(mine);
        if (currentAlert.current && currentAlert.current.id !== next?.id) {
          needsAvailabilityRefresh.current = true;
          clearReview();
          setClosing(false);
          setShowResponse(false);
          setOutcome(safeIncident.current === currentAlert.current.id ? 'safe' : 'ended');
        }
        updateMyAlert(next);
      }
    } catch {
      // Keep the active response visible until a successful check confirms a change.
    }

    if (stillCurrent() && needsAvailabilityRefresh.current) {
      try {
        const freshProfile = await GuardiansService.getMyProfile();
        if (stillCurrent()) {
          needsAvailabilityRefresh.current = false;
          setProfile(freshProfile);
        }
      } catch {
        // Retry availability on the next refresh.
      }
    }

    try {
      const list = await GuardiansService.getActiveIncidents();
      if (stillCurrent()) {
        const open = Array.isArray(list) ? list : [];
        if (selectedAlert.current !== null && !open.some(item => item.id === selectedAlert.current)) {
          clearReview();
          setOutcome('unavailable');
        }
        setIncidents(open);
        setListReady(true);
        setListFailed(false);
      }
    } catch (error: any) {
      if (!stillCurrent()) return;
      if (error?.statusCode === 403) {
        if (selectedAlert.current !== null) {
          clearReview();
          setOutcome('unavailable');
        }
        setIncidents([]);
        setProfile(previous => previous && { ...previous, is_approved: false });
      } else {
        setListFailed(true);
      }
    }
  }, [actions, clearReview, updateMyAlert]);

  useEffect(() => {
    if (!approved) return undefined;
    const stopRepeating = startRepeating(refresh);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      refreshSequence.current += 1;
      subscription.remove();
      stopRepeating();
    };
  }, [approved, refresh]);

  // Live: any server event on /ws/guardians (new alert, escalation, a response) reloads the lists now.
  useEffect(() => {
    if (!approved) return undefined;
    return connectGuardianAlerts({
      url: `${API_CONFIG.WS_URL}/ws/guardians`,
      getToken: () => ApiClient.getToken(),
      onEvent: (_event, safeIncidentId) => {
        if (safeIncidentId !== undefined && currentAlert.current?.id === safeIncidentId) {
          safeIncident.current = safeIncidentId;
        }
        void refresh();
      },
      onState: setLive,
    });
  }, [approved, refresh]);

  // On the way to an alert, send the position as often as the server asks. Stops at arrival or when the alert is gone.
  const trackingAlertId = myAlert && myAlert.stage === 'ACCEPTED' ? myAlert.id : null;
  useEffect(() => {
    if (trackingAlertId === null) return undefined;
    return startPositionSharing({
      getPosition: async () => {
        const fix = await LocationService.getLocationForSOS();
        return fix.kind === 'fresh' ? { latitude: fix.latitude, longitude: fix.longitude } : null;
      },
      send: (latitude, longitude) => GuardiansService.sendLocation(latitude, longitude),
      onSent: (p) => setMyPos({ lat: p.latitude, lng: p.longitude }),
    });
  }, [trackingAlertId]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
  };

  // Only a fresh GPS position is sent: an old one would send guardians to the wrong place.
  const shareLocation = async (): Promise<string> => {
    try {
      const fix = await LocationService.getLocationForSOS();
      if (fix.kind !== 'fresh') {
        return 'No current GPS position, so alerts near you will not reach you until you share your location.';
      }
      await GuardiansService.sendLocation(fix.latitude, fix.longitude);
      setMyPos({ lat: fix.latitude, lng: fix.longitude });
      return 'Location shared.';
    } catch {
      return 'Could not share your location.';
    }
  };

  const onShareLocation = async () => {
    if (busy) return;
    setBusy(true);
    const text = await shareLocation();
    setNotice({ kind: text === 'Location shared.' ? 'ok' : 'error', text });
    setBusy(false);
  };

  const changeAvailability = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const out = await GuardiansService.setAvailability(on);
      setProfile((p) => (p ? { ...p, is_available: !!out.is_available } : p));
      let text = on ? 'You are available.' : 'You are not available.';
      if (on) text += ' ' + (await shareLocation());
      setNotice({ kind: 'ok', text });
    } catch {
      setNotice({ kind: 'error', text: 'Could not change availability. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const respond = async (incident: ActiveIncident, type: 'ACCEPTED' | 'DECLINED') => {
    if (busy || sendingResponse.current) return;
    let eta: number | undefined;
    if (type === 'ACCEPTED') {
      const parsed = parseArrivalMinutes(arrivalText);
      if (parsed === null) {
        setNotice({ kind: 'error', text: 'Enter the arrival estimate as whole minutes, 0 to 1440.' });
        return;
      }
      eta = parsed;
    }
    sendingResponse.current = true;
    setBusy(true);
    setNotice(null);
    actions.begin();
    try {
      await GuardiansService.respond(incident.id, type, eta);
      clearReview();
      if (type === 'ACCEPTED') {
        setShowResponse(true);
        updateMyAlert({ id: incident.id, type: incident.type, latitude: incident.latitude, longitude: incident.longitude, stage: 'ACCEPTED' });
        setIncidents((prev) => prev.filter((i) => i.id !== incident.id));
        setProfile((p) => (p ? { ...p, is_available: false } : p));
        setNotice({ kind: 'ok', text: 'You took this alert. Go to the location and mark when you arrive.' });
      } else {
        setHiddenIncidents((prev) => [...prev, incident.id]);
        setOutcome('declined');
      }
    } catch (e: any) {
      if ([403, 404, 409].includes(e?.statusCode)) {
        clearReview();
        setHiddenIncidents(previous => [...previous, incident.id]);
        setOutcome('unavailable');
      } else {
        setNotice({ kind: 'error', text: describeRespondError(e) });
      }
    } finally {
      actions.end();
      sendingResponse.current = false;
      setBusy(false);
    }
  };

  const progress = async (type: 'ARRIVED' | 'COMPLETED') => {
    if (busy || sendingResponse.current || !myAlert) return;
    sendingResponse.current = true;
    setBusy(true);
    setNotice(null);
    actions.begin();
    try {
      await GuardiansService.respond(myAlert.id, type);
      if (type === 'ARRIVED') {
        updateMyAlert({ ...myAlert, stage: 'ARRIVED' });
        setNotice({ kind: 'ok', text: 'Arrival recorded.' });
      } else {
        updateMyAlert(null);
        setClosing(false);
        setShowResponse(false);
        setProfile((p) => (p ? { ...p, is_available: true } : p));
        setNotice({ kind: 'ok', text: 'Alert completed. You are available again.' });
      }
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeRespondError(e) });
    } finally {
      actions.end();
      sendingResponse.current = false;
      setBusy(false);
      void refresh();
    }
  };

  const visible = sortIncidents(incidents.filter((i) => !hiddenIncidents.includes(i.id)), myPos);
  const now = Date.now();

  const openNavigation = (alert: MyAlert) => {
    const url = navigationUrl(alert.latitude, alert.longitude);
    if (!url) {
      setNotice({ kind: 'error', text: 'This alert has no usable position to navigate to.' });
      return;
    }
    Linking.openURL(url).catch(() => setNotice({ kind: 'error', text: 'Could not open a maps app.' }));
  };

  const reviewAlert = useCallback((id: number) => {
    setNotice(null);
    setArrivalText('10');
    selectedAlert.current = id;
    setReviewing(true);
  }, []);
  useEffect(() => {
    if (typeof incident !== 'string' || !approved || !listReady || listFailed || openedIncoming.current === incident) return;
    const id = Number(incident);
    if (!Number.isSafeInteger(id) || id < 1) return;
    openedIncoming.current = incident;
    if (myAlert?.id === id) {
      setShowResponse(true);
    } else if (!myAlert && incidents.some(item => item.id === id) && !hiddenIncidents.includes(id)) {
      reviewAlert(id);
    } else {
      setOutcome('unavailable');
    }
  }, [approved, hiddenIncidents, incident, incidents, listFailed, listReady, myAlert, reviewAlert]);
  const selected = reviewing ? incidents.find(incident => incident.id === selectedAlert.current) : null;
  const shown = selected ?? (showResponse ? myAlert : null);
  const heading = selected ? 'Incoming alert' : closing ? 'Close incident?' :
    myAlert?.stage === 'ARRIVED' ? 'You’ve arrived' : 'You’re on the way';
  const art = shown && homeCategories.find(category => getIncidentType(category.code).apiType === shown.type)?.image;
  const shownDistance = selected && myPos ? distanceKm(myPos.lat, myPos.lng, selected.latitude, selected.longitude) : null;

  function closeResponse() {
    if (sendingResponse.current) return;
    if (closing) setClosing(false);
    else {
      clearReview();
      setShowResponse(false);
    }
    setNotice(null);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.back}>
          <HomeIcon name="back" size={21} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>Guardian alerts</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={authColors.ink} style={styles.loader} />}
      {gate === 'not_guardian' && (
        <Text style={[roleStatusText.body, styles.loader]}>
          This account has no guardian profile, so there are no alerts to answer.
        </Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={roleStatusText.body}>Could not load your guardian profile.</Text>
          <RoleStatusAction label="Try again" onPress={loadProfile} />
        </View>
      )}

      {gate === 'guardian' && profile && (
        <>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {notice && (
              <RoleStatusCard>
                <View style={roleStatusText.stack}>
                  <RoleStatusLabel
                    label={notice.kind === 'error' ? 'Action needed' : 'Update'}
                    tone={notice.kind === 'error' ? 'danger' : 'ok'}
                  />
                  <Text accessibilityRole="alert" style={roleStatusText.body}>{notice.text}</Text>
                </View>
              </RoleStatusCard>
            )}

            {myAlert ? (
              <RoleStatusCard>
                <View style={roleStatusText.stack}>
                  <RoleStatusLabel label={myAlert.stage === 'ACCEPTED' ? 'On the way' : 'Arrived'} tone="info" />
                  <Text accessibilityRole="header" style={roleStatusText.title}>{myAlert.type}</Text>
                  <RoleStatusAction label="View response" variant="secondary" onPress={() => setShowResponse(true)} />
                </View>
              </RoleStatusCard>
            ) : (
              <RoleStatusCard>
                <View style={roleStatusText.stack}>
                  <RoleStatusLabel
                    label={!approved ? 'Awaiting approval' : profile.is_available ? 'Available' : 'Unavailable'}
                    tone={!approved ? 'warn' : profile.is_available ? 'ok' : 'neutral'}
                  />
                  <Text accessibilityRole="header" style={roleStatusText.title}>{profile.certificate_type}</Text>
                  <Text style={roleStatusText.body}>
                    {profile.total_responses} taken · {profile.successful_responses} completed
                  </Text>
                  {approved ? (
                    <>
                      <RoleStatusAction
                        label={profile.is_available ? 'Go unavailable' : 'Go available'}
                        variant={profile.is_available ? 'secondary' : undefined}
                        disabled={busy}
                        onPress={() => changeAvailability(!profile.is_available)}
                      />
                      <RoleStatusAction label="Share my location" variant="ghost" disabled={busy} onPress={onShareLocation} />
                    </>
                  ) : (
                    <Text style={roleStatusText.body}>You can respond once an admin approves your guardian application.</Text>
                  )}
                </View>
              </RoleStatusCard>
            )}

            {approved && !myAlert && (
              <>
                <Text accessibilityRole="header" style={roleStatusText.title}>Open alerts</Text>
                <Text style={roleStatusText.body}>
                  {live === 'live' ? 'Live updates on' : 'Checking for alerts every 10 seconds'}
                </Text>
                {listFailed && (
                  <Text accessibilityRole="alert" style={roleStatusText.body}>
                    Couldn’t refresh alerts. Showing the last available list.
                  </Text>
                )}
                {!listFailed && visible.length === 0 && (
                  <Text style={roleStatusText.body}>No open alerts right now.</Text>
                )}
                {visible.map((incident) => {
                  const ago = minutesAgo(incident.created_at, now);
                  const distance = myPos
                    ? distanceKm(myPos.lat, myPos.lng, incident.latitude, incident.longitude)
                    : null;
                  const details = [
                    ago === null ? '' : String(ago) + ' min ago',
                    distance === null ? '' : 'About ' + distance.toFixed(1) + ' km away',
                  ].filter(Boolean).join(' · ');

                  return (
                    <RoleStatusCard key={incident.id}>
                      <View style={roleStatusText.stack}>
                        <Text style={roleStatusText.title}>{incident.type}</Text>
                        {!!details && <Text style={roleStatusText.body}>{details}</Text>}
                        <RoleStatusAction label="Review alert" variant="secondary" disabled={busy} onPress={() => reviewAlert(incident.id)} />
                      </View>
                    </RoleStatusCard>
                  );
                })}
              </>
            )}
          </ScrollView>
        </>
      )}
      {outcome && <GuardianOutcome kind={outcome} onBack={() => { setOutcome(null); setNotice(null); }} />}
      {!outcome && shown && <GuardianResponseSheet title={heading} onBack={closeResponse}
        map={<IncidentMap fill pins={incidentPins(shown.latitude, shown.longitude, shown.type, myPos)}
          view={{ lat: shown.latitude, lng: shown.longitude, zoom: homeMapDefault.zoom, token: shown.id }} route={myAlertRoute(myAlert)} />}>
        {notice?.kind === 'error' && <Text accessibilityRole="alert" style={styles.responseError}>{notice.text}</Text>}
        {selected ? (
          <>
            <View style={styles.responseAbout}>
              {art && <Image source={art} style={styles.art} resizeMode="contain" />}
              <View style={styles.responseCopy}>
                <Text style={styles.responseLabel}>{selected.type}</Text>
                {shownDistance !== null && <Text style={styles.responseText}>{shownDistance.toFixed(1)} km away</Text>}
              </View>
            </View>
            <Text style={styles.responseText}>Reporter details are shared after you accept.</Text>
            <TextInput accessibilityLabel="Arrival estimate in minutes" placeholder="Arrival estimate in minutes"
              value={arrivalText} onChangeText={setArrivalText} keyboardType="number-pad" maxLength={4}
              editable={!busy} style={styles.estimate} />
            <GuardianResponseButton label="Accept" primary disabled={busy} onPress={() => void respond(selected, 'ACCEPTED')} />
            <GuardianResponseButton label="Decline" disabled={busy} onPress={() => void respond(selected, 'DECLINED')} />
          </>
        ) : myAlert && (
          <>
            <GuardianStages step={closing ? 3 : myAlert.stage === 'ARRIVED' ? 2 : 1} />
            {closing ? (
              <>
                <Text style={styles.responseText}>This tells the reporter and the control room it’s closed.</Text>
                <GuardianResponseButton label="Confirm closure" primary disabled={busy} onPress={() => void progress('COMPLETED')} />
                <GuardianResponseButton label="Not yet" disabled={busy} onPress={() => setClosing(false)} />
              </>
            ) : myAlert.stage === 'ARRIVED' ? (
              <>
                <Text style={styles.responseText}>Stay with the reporter until help is no longer needed.</Text>
                <GuardianResponseButton label="Close incident" primary disabled={busy} onPress={() => setClosing(true)} />
              </>
            ) : (
              <>
                <View style={styles.responseAbout}>
                  <View style={styles.responseCopy}>
                    <Text style={styles.responseText}>Reporter</Text>
                    <Text style={styles.responseLabel}>{myAlert.reporter || 'Name unavailable'}</Text>
                  </View>
                  {!!myAlertRouteText(myAlert) && <Text style={styles.responseCopy}>{myAlertRouteText(myAlert)}</Text>}
                </View>
                <GuardianResponseButton label="I’ve arrived" primary disabled={busy} onPress={() => void progress('ARRIVED')} />
                <GuardianResponseButton label="Open in Maps" disabled={busy} onPress={() => openNavigation(myAlert)} />
              </>
            )}
            {!closing && <ResponseDetailsEditor key={myAlert.id} incidentId={myAlert.id} />}
          </>
        )}
      </GuardianResponseSheet>}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: 560,
    alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 8 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: authColors.white, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, fontFamily: authFonts.heading, fontSize: 24, color: authColors.ink },
  loader: { margin: 20 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20, gap: 16 },
  responseAbout: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFFBF',
    padding: 12, borderWidth: 1, borderColor: authColors.line, borderRadius: 20 },
  responseCopy: { flex: 1 },
  responseText: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14, lineHeight: 19 },
  responseLabel: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 16 },
  responseError: { fontFamily: authFonts.semibold, color: authColors.error, fontSize: 13,
    backgroundColor: '#FBE1DA', padding: 10, borderRadius: 15, overflow: 'hidden' },
  art: { width: 58, height: 58 },
  estimate: { minHeight: 44, borderWidth: 1, borderColor: authColors.line, borderRadius: 14,
    paddingHorizontal: 12, fontFamily: authFonts.body, color: authColors.ink, backgroundColor: '#FFFFFFBF' },
});
