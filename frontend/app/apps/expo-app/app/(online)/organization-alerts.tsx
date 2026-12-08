// Organization alerts: live alert list and status actions for members of an approved organization.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { AppBar, Button, Card, StatusChip } from '../../components/ui';
import { colors, spacing, typography } from '../config/theme';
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
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const submitting = useRef(false);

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
    if (
      submitting.current ||
      !abilities ||
      !statusChoices(abilities, incident).includes(status)
    ) return;
    submitting.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await OrganizationsService.setIncidentStatus(incident.id, status);
      setPendingStatus(null);
      if (status === 'resolved' || status === 'cancelled') setSelectedId(null);
      setNotice({ kind: 'ok', text: `Status set to ${statusLabel(status)}.` });
      setIncidents((prev) =>
        status === 'resolved' || status === 'cancelled'
          ? prev.filter((i) => i.id !== incident.id)
          : prev.map((i) => (i.id === incident.id ? { ...i, status } : i)),
      );
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeStatusError(e) });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const now = Date.now();

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Organization alerts" onBack={goBack} />

      {gate === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.loader} />}
      {gate === 'not_member' && (
        <Text style={[styles.body, styles.loader]}>
          Your organization role does not have access to alerts.
        </Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your organization permissions.</Text>
          <Button label="Try again" onPress={loadAbilities} fullWidth />
        </View>
      )}

      {member && abilities && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={styles.title}>{abilities.organization?.name}</Text>
            <StatusChip
              label={live === 'live' ? 'Live updates' : 'Checking every 10 seconds'}
              tone={live === 'live' ? 'ok' : 'neutral'}
            />
            <Text style={styles.body}>
              {abilities.incident_types.length ? 'Alert types: ' + abilities.incident_types.join(', ') : 'All alert types'}
              {!abilities.can_update_status ? ' · View only' : ''}
            </Text>
          </View>

          {notice && (
            <Text accessibilityRole="alert" style={styles.body}>{notice.text}</Text>
          )}

          <Text accessibilityRole="header" style={styles.title}>Active incidents</Text>
          {listFailed && (
            <Text accessibilityRole="alert" style={styles.body}>
              Could not refresh. Showing the last available list.
            </Text>
          )}
          {!listFailed && incidents.length === 0 && (
            <Text style={styles.body}>No active incidents for your organization.</Text>
          )}

          {incidents.map((incident) => {
            const age = incident.created_at ? minutesAgo(incident.created_at, now) : null;
            const selected = selectedId === incident.id;
            const choices = statusChoices(abilities, incident);
            const confirmation = selected && pendingStatus && choices.includes(pendingStatus)
              ? pendingStatus
              : null;

            return (
              <Card key={incident.id}>
                <View style={styles.stack}>
                  <StatusChip label={statusLabel(incident.status)} tone="info" />
                  <Text style={styles.title}>{incident.type}</Text>
                  {age !== null && <Text style={styles.body}>{age} min ago</Text>}
                  <Button
                    label={selected ? 'Close details' : 'Review incident'}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => {
                      setPendingStatus(null);
                      setSelectedId(selected ? null : incident.id);
                    }}
                    fullWidth
                  />
                  {selected && (
                    <>
                      <IncidentMap pins={incidentPins(incident.latitude, incident.longitude, incident.type, null)} />
                      <Text selectable style={styles.body}>
                        {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
                        {incident.location_confidence ? ' · ' + incident.location_confidence : ''}
                        {incident.search_radius_m ? ' · about ' + incident.search_radius_m + ' m' : ''}
                      </Text>
                      {!!incident.reported_by && <Text style={styles.body}>Reported by {incident.reported_by}</Text>}
                      {!!incident.description && <Text style={styles.body}>{incident.description}</Text>}
                      {confirmation ? (
                        <>
                          <Text style={styles.body}>This will remove the incident from the active list.</Text>
                          <Button
                            label={confirmation === 'resolved' ? 'Confirm resolution' : 'Confirm cancellation'}
                            variant="danger"
                            disabled={busy}
                            onPress={() => changeStatus(incident, confirmation)}
                            fullWidth
                          />
                          <Button label="Keep incident open" variant="ghost" disabled={busy} onPress={() => setPendingStatus(null)} fullWidth />
                        </>
                      ) : (
                        choices.map((status) => (
                          <Button
                            key={status}
                            label={
                              status === 'in_progress' ? 'Start response' :
                              status === 'resolved' ? 'Resolve incident' :
                              status === 'cancelled' ? 'Cancel incident' :
                              'Set ' + statusLabel(status)
                            }
                            variant={status === 'in_progress' ? 'primary' : 'outline'}
                            disabled={busy}
                            onPress={() => {
                              if (status === 'resolved' || status === 'cancelled') {
                                setPendingStatus(status);
                              } else {
                                void changeStatus(incident, status);
                              }
                            }}
                            fullWidth
                          />
                        ))
                      )}
                    </>
                  )}
                </View>
              </Card>
            );
          })}
        </ScrollView>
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
});
