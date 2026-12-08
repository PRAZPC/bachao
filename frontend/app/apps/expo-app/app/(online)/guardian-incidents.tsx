// Guardian alerts: lists open alerts and lets an approved guardian accept or decline them.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  AppState,
  StatusBar,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AppBar, Button, Card, Field, StatusChip } from '../../components/ui';
import { colors, spacing, typography } from '../config/theme';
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

type Gate = 'loading' | 'guardian' | 'not_guardian' | 'error';
type Notice = { kind: 'ok' | 'error'; text: string } | null;

export default function GuardianIncidentsScreen() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('loading');
  const [profile, setProfile] = useState<GuardianProfile | null>(null);
  const [incidents, setIncidents] = useState<ActiveIncident[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [declined, setDeclined] = useState<number[]>([]);
  const [myAlert, setMyAlert] = useState<MyAlert | null>(null);
  const currentAlert = React.useRef<MyAlert | null>(null);
  const safeIncident = React.useRef<number | null>(null);
  const refreshSequence = React.useRef(0);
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
  const [mapFor, setMapFor] = useState<number | null>(null);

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
          setMapFor(null);
          setNotice({
            kind: 'ok',
            text: safeIncident.current === currentAlert.current.id
              ? 'The reporter marked themselves safe. Your response to that alert has ended.'
              : 'This alert is no longer assigned to you.',
          });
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
        setIncidents(Array.isArray(list) ? list : []);
        setListFailed(false);
      }
    } catch {
      if (stillCurrent()) setListFailed(true);
    }
  }, [actions, updateMyAlert]);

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
    if (busy) return;
    let eta: number | undefined;
    if (type === 'ACCEPTED') {
      const parsed = parseArrivalMinutes(arrivalText);
      if (parsed === null) {
        setNotice({ kind: 'error', text: 'Enter the arrival estimate as whole minutes, 0 to 1440.' });
        return;
      }
      eta = parsed;
    }
    setBusy(true);
    setNotice(null);
    actions.begin();
    try {
      await GuardiansService.respond(incident.id, type, eta);
      if (type === 'ACCEPTED') {
        updateMyAlert({ id: incident.id, type: incident.type, latitude: incident.latitude, longitude: incident.longitude, stage: 'ACCEPTED' });
        setIncidents((prev) => prev.filter((i) => i.id !== incident.id));
        setProfile((p) => (p ? { ...p, is_available: false } : p));
        setNotice({ kind: 'ok', text: 'You took this alert. Go to the location and mark when you arrive.' });
      } else {
        setDeclined((prev) => [...prev, incident.id]);
        setNotice({ kind: 'ok', text: 'Declined. The alert stays open for other guardians.' });
      }
    } catch (e: any) {
      if (e?.statusCode === 409 || e?.statusCode === 404) {
        setIncidents((prev) => prev.filter((i) => i.id !== incident.id));
      }
      setNotice({ kind: 'error', text: describeRespondError(e) });
    } finally {
      actions.end();
      setBusy(false);
    }
  };

  const progress = async (type: 'ARRIVED' | 'COMPLETED') => {
    if (busy || !myAlert) return;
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
        setProfile((p) => (p ? { ...p, is_available: true } : p));
        setNotice({ kind: 'ok', text: 'Alert completed. You are available again.' });
      }
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeRespondError(e) });
    } finally {
      actions.end();
      setBusy(false);
      void refresh();
    }
  };

  const visible = sortIncidents(incidents.filter((i) => !declined.includes(i.id)), myPos);
  const now = Date.now();

  const openNavigation = (alert: MyAlert) => {
    const url = navigationUrl(alert.latitude, alert.longitude);
    if (!url) {
      setNotice({ kind: 'error', text: 'This alert has no usable position to navigate to.' });
      return;
    }
    Linking.openURL(url).catch(() => setNotice({ kind: 'error', text: 'Could not open a maps app.' }));
  };

  const reviewAlert = (id: number) => {
    setArrivalText('10');
    setMapFor(id);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Guardian alerts" onBack={goBack} />

      {gate === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.loader} />}
      {gate === 'not_guardian' && (
        <Text style={[styles.body, styles.loader]}>
          This account has no guardian profile, so there are no alerts to answer.
        </Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your guardian profile.</Text>
          <Button label="Try again" onPress={loadProfile} fullWidth />
        </View>
      )}

      {gate === 'guardian' && profile && (
        <>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {notice && (
              <Card>
                <View style={styles.stack}>
                  <StatusChip
                    label={notice.kind === 'error' ? 'Action needed' : 'Update'}
                    tone={notice.kind === 'error' ? 'danger' : 'ok'}
                  />
                  <Text accessibilityRole="alert" style={styles.body}>{notice.text}</Text>
                </View>
              </Card>
            )}

            {myAlert ? (
              <Card>
                <View style={styles.stack}>
                  <StatusChip label={myAlert.stage === 'ACCEPTED' ? 'On the way' : 'Arrived'} tone="info" />
                  <Text accessibilityRole="header" style={styles.title}>{myAlert.type}</Text>
                  <IncidentMap
                    pins={incidentPins(myAlert.latitude, myAlert.longitude, myAlert.type, myPos)}
                    route={myAlertRoute(myAlert)}
                  />
                  {!!myAlertRouteText(myAlert) && <Text style={styles.body}>{myAlertRouteText(myAlert)}</Text>}
                  <Button label="Open directions" variant="secondary" onPress={() => openNavigation(myAlert)} fullWidth />
                </View>
              </Card>
            ) : (
              <Card>
                <View style={styles.stack}>
                  <StatusChip
                    label={!approved ? 'Awaiting approval' : profile.is_available ? 'Available' : 'Unavailable'}
                    tone={!approved ? 'warn' : profile.is_available ? 'ok' : 'neutral'}
                  />
                  <Text accessibilityRole="header" style={styles.title}>{profile.certificate_type}</Text>
                  <Text style={styles.body}>
                    {profile.total_responses} taken · {profile.successful_responses} completed
                  </Text>
                  {approved ? (
                    <>
                      <Button
                        label={profile.is_available ? 'Go unavailable' : 'Go available'}
                        variant={profile.is_available ? 'secondary' : 'primary'}
                        disabled={busy}
                        onPress={() => changeAvailability(!profile.is_available)}
                        fullWidth
                      />
                      <Button label="Share my location" variant="ghost" disabled={busy} onPress={onShareLocation} fullWidth />
                    </>
                  ) : (
                    <Text style={styles.body}>You can respond once an admin approves your guardian application.</Text>
                  )}
                </View>
              </Card>
            )}

            {approved && !myAlert && (
              <>
                <Text accessibilityRole="header" style={styles.title}>Open alerts</Text>
                <Text style={styles.body}>
                  {live === 'live' ? 'Live updates on' : 'Checking for alerts every 10 seconds'}
                </Text>
                {listFailed && (
                  <Text accessibilityRole="alert" style={styles.body}>
                    Couldn’t refresh alerts. Showing the last available list.
                  </Text>
                )}
                {!listFailed && visible.length === 0 && (
                  <Text style={styles.body}>No open alerts right now.</Text>
                )}
                {visible.map((incident) => {
                  const ago = minutesAgo(incident.created_at, now);
                  const distance = myPos
                    ? distanceKm(myPos.lat, myPos.lng, incident.latitude, incident.longitude)
                    : null;
                  const details = [
                    ago === null ? '' : String(ago) + ' min ago',
                    distance === null ? '' : 'About ' + distance.toFixed(1) + ' km away',
                    incident.creator ? 'Reported by ' + incident.creator : '',
                  ].filter(Boolean).join(' · ');
                  const reviewing = mapFor === incident.id;

                  return (
                    <Card key={incident.id}>
                      <View style={styles.stack}>
                        <Text style={styles.title}>{incident.type}</Text>
                        {!!details && <Text style={styles.body}>{details}</Text>}
                        {reviewing ? (
                          <>
                            <IncidentMap pins={incidentPins(incident.latitude, incident.longitude, incident.type, myPos)} />
                            <Field
                              label="Arrival estimate in minutes"
                              value={arrivalText}
                              onChangeText={setArrivalText}
                              keyboardType="number-pad"
                              maxLength={4}
                              editable={!busy}
                            />
                            <Button label="Accept alert" disabled={busy} onPress={() => respond(incident, 'ACCEPTED')} fullWidth />
                            <Button label="Decline alert" variant="secondary" disabled={busy} onPress={() => respond(incident, 'DECLINED')} fullWidth />
                            <Button label="Close details" variant="ghost" disabled={busy} onPress={() => setMapFor(null)} fullWidth />
                          </>
                        ) : (
                          <Button label="Review alert" variant="secondary" disabled={busy} onPress={() => reviewAlert(incident.id)} fullWidth />
                        )}
                      </View>
                    </Card>
                  );
                })}
              </>
            )}
          </ScrollView>
          {myAlert && (
            <View style={styles.footer}>
              {myAlert.stage === 'ACCEPTED' ? (
                <Button label="I have arrived" disabled={busy} onPress={() => progress('ARRIVED')} fullWidth />
              ) : (
                <Button label="Complete response" disabled={busy} onPress={() => progress('COMPLETED')} fullWidth />
              )}
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loader: { margin: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  stack: { gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
  footer: {
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface1,
  },
});
