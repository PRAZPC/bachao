// Guardian alerts: lists open alerts and lets an approved guardian accept or decline them.
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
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
      const stillCurrent = actions.snapshot();
      try {
        const mine = await GuardiansService.getMyAlert();
        if (stillCurrent()) setMyAlert(toMyAlert(mine));
      } catch {
        // keep what is on screen; the next check tries again
      }
      try {
        const list = await GuardiansService.getActiveIncidents();
        if (stillCurrent()) setIncidents(Array.isArray(list) ? list : []);
        setListFailed(false);
      } catch {
        setListFailed(true);
      }
  }, [actions]);

  useEffect(() => {
    if (!approved) return undefined;
    return startRepeating(refresh);
  }, [approved, refresh]);

  // Live: any server event on /ws/guardians (new alert, escalation, a response) reloads the lists now.
  useEffect(() => {
    if (!approved) return undefined;
    return connectGuardianAlerts({
      url: `${API_CONFIG.WS_URL}/ws/guardians`,
      getToken: () => ApiClient.getToken(),
      onEvent: () => {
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
        setMyAlert({ id: incident.id, type: incident.type, latitude: incident.latitude, longitude: incident.longitude, stage: 'ACCEPTED' });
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
        setMyAlert({ ...myAlert, stage: 'ARRIVED' });
        setNotice({ kind: 'ok', text: 'Arrival recorded.' });
      } else {
        setMyAlert(null);
        setProfile((p) => (p ? { ...p, is_available: true } : p));
        setNotice({ kind: 'ok', text: 'Alert completed. You are available again.' });
      }
    } catch (e: any) {
      if (e?.statusCode === 409 || e?.statusCode === 404) setMyAlert(null);
      setNotice({ kind: 'error', text: describeRespondError(e) });
    } finally {
      actions.end();
      setBusy(false);
    }
  };

  const visible = sortIncidents(incidents.filter((i) => !declined.includes(i.id)), myPos);
  const now = Date.now();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Guardian alerts</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={Colors.primary} style={styles.loader} />}

      {gate === 'not_guardian' && (
        <Text style={styles.plain}>This account has no guardian profile, so there are no alerts to answer.</Text>
      )}

      {gate === 'error' && (
        <View style={styles.pad}>
          <Text style={styles.plain}>Could not load your guardian profile.</Text>
          <TouchableOpacity onPress={loadProfile} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {gate === 'guardian' && profile && (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{profile.certificate_type}</Text>
            <Text style={styles.muted}>
              {profile.is_approved ? 'Approved guardian' : 'Waiting for admin approval'} - {profile.total_responses} taken,{' '}
              {profile.successful_responses} completed
            </Text>
            {profile.is_approved && (
              <View style={styles.row}>
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => changeAvailability(!profile.is_available)}
                  style={profile.is_available ? styles.buttonAlt : styles.button}
                >
                  <Text style={profile.is_available ? styles.buttonAltText : styles.buttonText}>
                    {profile.is_available ? 'Go unavailable' : 'Go available'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity disabled={busy} onPress={onShareLocation} style={styles.buttonAlt}>
                  <Text style={styles.buttonAltText}>Share my location</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {!profile.is_approved && (
            <Text style={styles.plain}>You cannot take alerts until an admin approves your guardian application.</Text>
          )}

          {notice && (
            <View style={notice.kind === 'ok' ? styles.noticeOk : styles.noticeError}>
              <Text style={styles.noticeText}>{notice.text}</Text>
            </View>
          )}

          {myAlert && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Your alert: {myAlert.type}</Text>
              <Text style={styles.muted}>
                {myAlert.stage === 'ACCEPTED' ? 'On your way.' : 'You have arrived.'}
              </Text>
              <IncidentMap pins={incidentPins(myAlert.latitude, myAlert.longitude, myAlert.type, myPos)} route={myAlertRoute(myAlert)} />
              {myAlertRouteText(myAlert) !== '' && <Text style={styles.muted}>{myAlertRouteText(myAlert)}</Text>}
              <View style={styles.row}>
                {myAlert.stage === 'ACCEPTED' && (
                  <TouchableOpacity disabled={busy} onPress={() => progress('ARRIVED')} style={styles.button}>
                    <Text style={styles.buttonText}>I have arrived</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => {
                    const url = navigationUrl(myAlert.latitude, myAlert.longitude);
                    if (!url) {
                      setNotice({ kind: 'error', text: 'This alert has no usable position to navigate to.' });
                      return;
                    }
                    Linking.openURL(url).catch(() => setNotice({ kind: 'error', text: 'Could not open a maps app.' }));
                  }}
                  style={styles.buttonAlt}
                >
                  <Text style={styles.buttonAltText}>Navigate</Text>
                </TouchableOpacity>
                <TouchableOpacity disabled={busy} onPress={() => progress('COMPLETED')} style={styles.buttonAlt}>
                  <Text style={styles.buttonAltText}>Completed</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {profile.is_approved && (
            <>
              <Text style={styles.sectionTitle}>Open alerts</Text>
              <View style={styles.row}>
                <Text style={styles.muted}>Arrival estimate (minutes):</Text>
                <TextInput
                  value={arrivalText}
                  onChangeText={setArrivalText}
                  keyboardType="number-pad"
                  style={styles.input}
                  maxLength={4}
                />
              </View>
              <Text style={styles.muted}>{live === 'live' ? 'Live updates on.' : 'Live updates off, checking every 10 seconds.'}</Text>
              {listFailed && <Text style={styles.muted}>Could not refresh the list. Showing the last one.</Text>}
              {visible.length === 0 && <Text style={styles.plain}>No open alerts right now. The list refreshes every 10 seconds.</Text>}
              {visible.map((incident) => {
                const ago = minutesAgo(incident.created_at, now);
                const dist = myPos
                  ? distanceKm(myPos.lat, myPos.lng, incident.latitude, incident.longitude)
                  : null;
                return (
                  <View key={incident.id} style={styles.card}>
                    <Text style={styles.cardTitle}>{incident.type}</Text>
                    <Text style={styles.muted}>
                      {ago === null ? '' : `${ago} min ago`}
                      {dist === null ? '' : ` - about ${dist.toFixed(1)} km from you`}
                      {incident.creator ? ` - reported by ${incident.creator}` : ''}
                    </Text>
                    <View style={styles.row}>
                      <TouchableOpacity
                        disabled={busy || !!myAlert}
                        onPress={() => respond(incident, 'ACCEPTED')}
                        style={myAlert ? styles.buttonDisabled : styles.button}
                      >
                        <Text style={styles.buttonText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity disabled={busy} onPress={() => respond(incident, 'DECLINED')} style={styles.buttonAlt}>
                        <Text style={styles.buttonAltText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                    {myAlert && <Text style={styles.muted}>Finish your current alert first.</Text>}
                    <TouchableOpacity onPress={() => setMapFor(mapFor === incident.id ? null : incident.id)}>
                      <Text style={styles.linkText}>{mapFor === incident.id ? 'Hide map' : 'Show on map'}</Text>
                    </TouchableOpacity>
                    {mapFor === incident.id && (
                      <IncidentMap pins={incidentPins(incident.latitude, incident.longitude, incident.type, myPos)} />
                    )}
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backButton: { padding: 4 },
  title: { fontSize: 20, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary },
  loader: { marginTop: 40 },
  pad: { padding: 16, gap: 12 },
  plain: { fontSize: 14, color: Colors.textSecondary, padding: 16 },
  muted: { fontSize: 13, color: Colors.textSecondary },
  sectionTitle: { fontSize: 16, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary, marginTop: 8 },
  card: { backgroundColor: Colors.white, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { fontSize: 16, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  button: { backgroundColor: Colors.accentRed, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
  buttonDisabled: { backgroundColor: Colors.textTertiaryAlt, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
  buttonText: { color: Colors.white, fontSize: 14, fontFamily: 'PublicSans_600SemiBold' },
  buttonAlt: { borderColor: Colors.accentRed, borderWidth: 1, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
  buttonAltText: { color: Colors.accentRed, fontSize: 14, fontFamily: 'PublicSans_600SemiBold' },
  input: { backgroundColor: Colors.white, borderColor: Colors.borderLight, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, width: 70, fontSize: 14 },
  noticeOk: { backgroundColor: '#ECFDF5', borderColor: Colors.success, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeError: { backgroundColor: '#FEF2F2', borderColor: Colors.accentRed, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 14, color: Colors.textPrimary },
  linkText: { fontSize: 13, color: Colors.accentRed, fontFamily: 'PublicSans_600SemiBold' },
});
