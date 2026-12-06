// Organization alerts: live alert list and status actions for members of an approved organization.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { API_CONFIG } from '../config/api.config';
import ApiClient from '../services/api/client';
import { OrganizationsService } from '../services/api/organization.service';
import { incidentPins } from '../services/mapHtml';
import IncidentMap from '../../components/IncidentMap';
import type { OrganizationAbilities, OrganizationIncident } from '../services/api/organization.service';
import { minutesAgo, startRepeating } from '../services/guardianIncidents';
import {
  connectOrganizationAlerts,
  describeStatusError,
  statusChoices,
  statusLabel,
} from '../services/organizationAlerts';
import type { SocketState } from '../services/organizationAlerts';

type Gate = 'loading' | 'member' | 'not_member' | 'error';
type Notice = { kind: 'ok' | 'error'; text: string } | null;

export default function OrganizationAlertsScreen() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('loading');
  const [abilities, setAbilities] = useState<OrganizationAbilities | null>(null);
  const [incidents, setIncidents] = useState<OrganizationIncident[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [live, setLive] = useState<SocketState>('offline');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const loading = useRef(false);
  const [mapFor, setMapFor] = useState<number | null>(null);

  const loadAbilities = useCallback(async () => {
    setGate('loading');
    try {
      const a = await OrganizationsService.getAbilities();
      setAbilities(a);
      setGate(a.can_receive_alerts ? 'member' : 'not_member');
    } catch {
      setGate('error');
    }
  }, []);

  useEffect(() => {
    void loadAbilities();
  }, [loadAbilities]);

  const refresh = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const out = await OrganizationsService.getIncidents();
      setIncidents(Array.isArray(out.incidents) ? out.incidents : []);
      setListFailed(false);
    } catch {
      setListFailed(true);
    } finally {
      loading.current = false;
    }
  }, []);

  const member = gate === 'member';

  // The 10 s check is the base; it also catches anything the socket missed.
  useEffect(() => {
    if (!member) return undefined;
    return startRepeating(refresh);
  }, [member, refresh]);

  // The socket is a live trigger: a new alert reloads the list at once.
  useEffect(() => {
    if (!member) return undefined;
    return connectOrganizationAlerts({
      url: `${API_CONFIG.WS_URL}/ws/organizations`,
      getToken: () => ApiClient.getToken(),
      onState: setLive,
      onAlert: (a) => {
        setNotice({ kind: 'ok', text: `New alert: ${a.type}` });
        void refresh();
      },
    });
  }, [member, refresh]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
  };

  const changeStatus = async (incident: OrganizationIncident, status: string) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await OrganizationsService.setIncidentStatus(incident.id, status);
      setNotice({ kind: 'ok', text: `Status set to ${statusLabel(status)}.` });
      setIncidents((prev) =>
        status === 'resolved' || status === 'cancelled'
          ? prev.filter((i) => i.id !== incident.id)
          : prev.map((i) => (i.id === incident.id ? { ...i, status } : i)),
      );
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeStatusError(e) });
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Organization alerts</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={Colors.primary} style={styles.loader} />}

      {gate === 'not_member' && (
        <Text style={styles.plain}>
          Your account is not a member of an approved organization whose role can receive alerts.
        </Text>
      )}

      {gate === 'error' && (
        <View style={styles.pad}>
          <Text style={styles.plain}>Could not load your organization abilities.</Text>
          <TouchableOpacity onPress={loadAbilities} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {member && abilities && (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{abilities.organization?.name}</Text>
            <Text style={styles.muted}>
              Live connection: {live === 'live' ? 'on' : live === 'connecting' ? 'connecting' : 'off (the list still refreshes every 10 seconds)'}
            </Text>
            <Text style={styles.muted}>
              {abilities.incident_types.length ? `Alert types: ${abilities.incident_types.join(', ')}` : 'Alert types: all'}
              {abilities.can_update_status ? ` - you may set: ${abilities.allowed_statuses.map(statusLabel).join(', ')}` : ' - you cannot change statuses'}
            </Text>
          </View>

          {notice && (
            <View style={notice.kind === 'ok' ? styles.noticeOk : styles.noticeError}>
              <Text style={styles.noticeText}>{notice.text}</Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>Active incidents</Text>
          {listFailed && <Text style={styles.muted}>Could not refresh the list. Showing the last one.</Text>}
          {incidents.length === 0 && <Text style={styles.plain}>No active incidents for your organization right now.</Text>}
          {incidents.map((incident) => {
            const ago = incident.created_at ? minutesAgo(incident.created_at, now) : null;
            const choices = statusChoices(abilities, incident);
            return (
              <View key={incident.id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {incident.type} - {statusLabel(incident.status)}
                </Text>
                <Text style={styles.muted}>
                  {ago === null ? '' : `${ago} min ago - `}
                  {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
                  {incident.location_confidence ? ` - ${incident.location_confidence}` : ''}
                  {incident.search_radius_m ? ` (about ${incident.search_radius_m} m)` : ''}
                </Text>
                {incident.reported_by ? <Text style={styles.muted}>Reported by {incident.reported_by}</Text> : null}
                <TouchableOpacity onPress={() => setMapFor(mapFor === incident.id ? null : incident.id)}>
                  <Text style={styles.linkText}>{mapFor === incident.id ? 'Hide map' : 'Show on map'}</Text>
                </TouchableOpacity>
                {mapFor === incident.id && (
                  <IncidentMap pins={incidentPins(incident.latitude, incident.longitude, incident.type, null)} />
                )}
                {incident.description ? <Text style={styles.muted}>{incident.description}</Text> : null}
                {choices.length > 0 && (
                  <View style={styles.row}>
                    {choices.map((s) => (
                      <TouchableOpacity key={s} disabled={busy} onPress={() => changeStatus(incident, s)} style={styles.button}>
                        <Text style={styles.buttonText}>Set {statusLabel(s)}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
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
  buttonText: { color: Colors.white, fontSize: 14, fontFamily: 'PublicSans_600SemiBold' },
  noticeOk: { backgroundColor: '#ECFDF5', borderColor: Colors.success, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeError: { backgroundColor: '#FEF2F2', borderColor: Colors.accentRed, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 14, color: Colors.textPrimary },
  linkText: { fontSize: 13, color: Colors.accentRed, fontFamily: 'PublicSans_600SemiBold' },
});
