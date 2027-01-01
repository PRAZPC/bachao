// Organization alerts: live alert list and status actions for members of an approved organization.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  BackHandler,
  Platform,
  useWindowDimensions,
  Image,
  Pressable,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authColors, authFonts } from '../config/authTheme';
import { useSheetDismiss } from '../../components/SheetMotion';
import { HomeGlass } from '../../components/home/HomeGlass';
import { HomeTabPane } from '../../components/home/HomeTabPane';
import { DrawerTabs, type DrawerTabItem } from '../../components/ui/DrawerTabs';
import { HomeIcon } from '../../components/home/HomeIcon';
import { OrganizationMembersList } from '../../components/organization/OrganizationMembersList';
import { homeCategories } from '../data/homeEmergencies';
import { getIncidentType } from '../utils/smsEncoder';
import { homeMapDefault } from '../services/homeMapHtml';
import { API_CONFIG } from '../config/api.config';
import ApiClient, { ApiClientError } from '../services/api/client';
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
type OrganizationTab = 'Alerts' | 'Incident' | 'Members';

function OrganizationAction({ title, onPress, primary = false, disabled = false }: {
  title: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[styles.action, primary && styles.primary]}>
      <Text style={[styles.label, primary && styles.white]}>{title}</Text>
    </Pressable>
  );
}

export default function OrganizationAlertsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<OrganizationTab>('Alerts');
  const [membersVisited, setMembersVisited] = useState(false);
  const bottom = Math.max(16, insets.bottom + 8);
  const panelHeight = Math.max(0, Math.min(520, height - bottom - Math.max(74, insets.top + 12)));
  const [loaded, setLoaded] = useState(false);
  const [gate, setGate] = useState<Gate>('loading');
  const [abilities, setAbilities] = useState<OrganizationAbilities | null>(null);
  const [incidents, setIncidents] = useState<OrganizationIncident[]>([]);
  const [listFailed, setListFailed] = useState(false);
  const [live, setLive] = useState<SocketState>('offline');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const loading = useRef(false);
  const revision = useRef(0);
  const { incident, organization, history } = useLocalSearchParams<{ incident?: string; organization?: string; history?: string }>();
  const openedFromWorkspace = useRef<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const submitting = useRef(false);

  const loadAbilities = useCallback(async () => {
    setGate('loading');
    try {
      const a = await OrganizationsService.getAbilities(organization);
      setAbilities(a);
      setGate(a.can_receive_alerts ? 'member' : 'not_member');
    } catch {
      setGate('error');
    }
  }, [organization]);

  useEffect(() => {
    void loadAbilities();
  }, [loadAbilities]);

  const refresh = useCallback(async () => {
    if (loading.current || submitting.current) return;
    loading.current = true;
    const currentRevision = revision.current;
    try {
      const access = await OrganizationsService.getAbilities(organization);
      if (currentRevision !== revision.current) return;
      setAbilities(access);
      if (!access.can_receive_alerts) {
        setGate('not_member');
        setIncidents([]);
        setSelectedId(null);
        return;
      }
      const out = await OrganizationsService.getIncidents(organization, history === '1');
      if (currentRevision !== revision.current) return;
      setIncidents([...(out.incidents ?? []), ...(out.closed_incidents ?? [])]);
      setListFailed(false);
      setLoaded(true);
    } catch (error) {
      if (currentRevision !== revision.current) return;
      if (error instanceof ApiClientError && [401, 403, 404].includes(error.statusCode)) {
        setGate('not_member');
        setAbilities(null);
        setIncidents([]);
        setSelectedId(null);
      } else {
        setListFailed(true);
      }
    } finally {
      loading.current = false;
    }
  }, [organization, history]);

  const member = gate === 'member';
  const activeOrganizationId = abilities?.organization?.id;

  // The 10 s check is the base; it also catches anything the socket missed.
  useEffect(() => {
    if (!member) return undefined;
    return startRepeating(refresh);
  }, [member, refresh]);

  // The socket is a live trigger: a new alert reloads the list at once.
  useEffect(() => {
    if (!member || !activeOrganizationId) return undefined;
    return connectOrganizationAlerts({
      url: `${API_CONFIG.WS_URL}/ws/organizations`,
      getToken: () => ApiClient.getToken(),
      onState: setLive,
      onAlert: (a) => {
        if (a.organizationId !== activeOrganizationId) return;
        setNotice({ kind: 'ok', text: `New alert: ${a.type}` });
        void refresh();
      },
    });
  }, [activeOrganizationId, member, refresh]);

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
    revision.current += 1;
    setBusy(true);
    setNotice(null);
    try {
      await OrganizationsService.setIncidentStatus(incident.id, status, organization);
      setPendingStatus(null);
      if (status === 'resolved' || status === 'cancelled') {
        setSelectedId(null);
        setTab('Alerts');
      }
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

  const selected = incidents.find(incident => incident.id === selectedId);
  const canOpen = !!abilities && (abilities.can_view_details || abilities.can_update_status);
  useEffect(() => {
    if (!incident || openedFromWorkspace.current === incident || !loaded) return;
    openedFromWorkspace.current = incident;
    if (!canOpen) return;
    const match = incidents.find(item => String(item.id) === incident);
    if (!match) {
      setNotice({ kind: 'error', text: 'This incident is no longer in your organization’s list.' });
      return;
    }
    setSelectedId(match.id);
    setTab('Incident');
  }, [canOpen, incident, incidents, loaded]);
  const incidentOpen = canOpen && selectedId !== null;
  const showDetails = tab === 'Incident' && incidentOpen;
  const activeTab = tab === 'Incident' && !incidentOpen ? 'Alerts' : tab;
  const items: DrawerTabItem<OrganizationTab>[] = [{ key: 'Alerts', label: 'Alerts' }];
  if (incidentOpen) items.push({ key: 'Incident', label: 'Incident', closeLabel: 'Close Incident' });
  items.push({ key: 'Members', label: 'Members' });
  const choices = abilities && selected ? statusChoices(abilities, selected) : [];
  const confirmation = pendingStatus && choices.includes(pendingStatus) ? pendingStatus : null;

  function selectTab(next: OrganizationTab) {
    if (busy) return;
    if (next === 'Members') setMembersVisited(true);
    setTab(next);
  }

  const closeIncident = useCallback(() => {
    if (submitting.current) return;
    setSelectedId(null);
    setPendingStatus(null);
    setTab(previous => previous === 'Incident' ? 'Alerts' : previous);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!showDetails) return;
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeIncident();
      return true;
    });
    return () => subscription.remove();
  }, [closeIncident, showDetails]));

  const { gesture, slide } = useSheetDismiss(closeIncident, reduced, incidentOpen && !busy);

  function openIncident(incident: OrganizationIncident) {
    if (busy || !canOpen) return;
    setPendingStatus(null);
    setSelectedId(incident.id);
    setTab('Incident');
  }

  function row(incident: OrganizationIncident) {
    const age = incident.created_at ? minutesAgo(incident.created_at, Date.now()) : null;
    const icon = homeCategories.find(category => getIncidentType(category.code).apiType === incident.type);
    return (
      <Pressable key={incident.id} accessibilityRole="button" onPress={() => openIncident(incident)} disabled={busy || !canOpen} style={styles.row}>
        {icon && <View style={styles.photo}><Image source={icon.image} style={styles.image} resizeMode="contain" /></View>}
        <View style={styles.copy}>
          <Text style={styles.label}>{icon?.title ?? incident.type}</Text>
          {age !== null && <Text style={styles.muted}>{age} min ago</Text>}
        </View>
        <Text style={styles.tag}>{statusLabel(incident.status)}</Text>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      {incidentOpen && selected && <View style={StyleSheet.absoluteFill}>
        <IncidentMap fill pins={incidentPins(selected.latitude, selected.longitude, selected.type, null)}
          view={{ lat: selected.latitude, lng: selected.longitude, zoom: homeMapDefault.zoom }} />
      </View>}
      <Animated.View pointerEvents="box-none" style={[styles.anchor, { bottom }, slide]}>
        <HomeGlass sheet style={[styles.sheet, member && { height: panelHeight }]}>
          {member ? (
            <GestureDetector gesture={gesture} touchAction="none">
              <View style={styles.tabStrip}>
                <DrawerTabs items={items} selected={activeTab} onSelect={selectTab} onClose={closeIncident} disabled={busy} />
              </View>
            </GestureDetector>
          ) : <View style={styles.grip} />}
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={showDetails ? closeIncident : goBack} style={styles.back}>
              <HomeIcon name="back" />
            </Pressable>
            <View style={styles.copy}>
              <Text style={styles.muted}>Organization</Text>
              <Text accessibilityRole="header" style={styles.title}>{abilities?.organization?.name || 'Organization alerts'}</Text>
            </View>
          </View>
          {notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice.text}</Text>}
          {!member && <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
            {gate === 'loading' && <ActivityIndicator accessibilityLabel="Loading organization alerts" color={authColors.red} />}
            {gate === 'not_member' && <Text style={styles.notice}>Your organization role does not have access to alerts.</Text>}
            {gate === 'error' && <OrganizationAction title="Couldn’t load permissions. Retry" onPress={loadAbilities} />}
          </ScrollView>}
          {member && abilities && <View style={styles.panes}>
            <HomeTabPane name="organization-alerts" active={activeTab === 'Alerts'} reduced={reduced} keepLayout>
              <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                {!loaded && !listFailed && <View accessible accessibilityLabel="Loading organization alerts" style={styles.list}>
                  {[0, 1, 2].map(item => <View key={item} style={styles.skeleton} />)}
                </View>}
                {listFailed && <OrganizationAction title="Couldn’t refresh. Retry" onPress={refresh} />}
                {loaded && !incidents.length && <View style={styles.row}>
                  <View style={styles.copy}>
                    <Text style={styles.label}>No alerts right now</Text>
                    <Text style={styles.muted}>New alerts appear here.</Text>
                  </View>
                </View>}
                {incidents.map(row)}
                {loaded && !listFailed && <Text style={styles.muted}>{live === 'live' ? 'Live updates' : 'Checking every 10 seconds'}</Text>}
              </ScrollView>
            </HomeTabPane>
            <HomeTabPane name="organization-incident" active={showDetails} reduced={reduced} keepLayout>
              {incidentOpen && <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                {selected ? (
                  <>
                    <View style={styles.row}>
                      <View style={styles.copy}>
                        <Text style={styles.label}>{selected.type}</Text>
                        <Text style={styles.muted}>
                          {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                          {selected.search_radius_m ? ` · about ${selected.search_radius_m} m` : ''}
                        </Text>
                        {abilities.can_view_details && !!selected.reported_by && <Text style={styles.muted}>Reported by {selected.reported_by}</Text>}
                        {abilities.can_view_details && !!selected.description && <Text style={styles.muted}>{selected.description}</Text>}
                      </View>
                      <Text style={styles.tag}>{statusLabel(selected.status)}</Text>
                    </View>
                    {confirmation ? (
                      <>
                        <Text style={styles.muted}>This will remove the incident from the active list.</Text>
                        <OrganizationAction title={confirmation === 'resolved' ? 'Confirm resolution' : 'Confirm cancellation'}
                          primary disabled={busy} onPress={() => { void changeStatus(selected, confirmation); }} />
                        <OrganizationAction title="Keep incident open" disabled={busy} onPress={() => setPendingStatus(null)} />
                      </>
                    ) : choices.map(status => (
                      <OrganizationAction key={status} primary={status === 'in_progress'} disabled={busy}
                        title={status === 'in_progress' ? 'Start response' : status === 'resolved' ? 'Resolve incident' : 'Cancel incident'}
                        onPress={() => {
                          if (status === 'in_progress') void changeStatus(selected, status);
                          else setPendingStatus(status);
                        }} />
                    ))}
                  </>
                ) : <Text style={styles.notice}>This incident is no longer available.</Text>}
              </ScrollView>}
            </HomeTabPane>
            <HomeTabPane name="organization-members" active={activeTab === 'Members'} reduced={reduced} keepLayout>
              {membersVisited && abilities.organization && <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
                <OrganizationMembersList key={abilities.organization.id} organizationId={abilities.organization.id}
                  active={activeTab === 'Members'} onManage={() => router.push({
                    pathname: '/(online)/organization-members', params: { organization: String(abilities.organization!.id) },
                  })} />
              </ScrollView>}
            </HomeTabPane>
          </View>}
        </HomeGlass>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2' },
  anchor: { position: 'absolute', top: 74, left: 10, right: 10, alignItems: 'center', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxHeight: '100%', maxWidth: 520, borderRadius: 32, padding: 14 },
  grip: { width: 36, height: 4, borderRadius: 4, alignSelf: 'center', backgroundColor: '#00000026', marginBottom: 12 },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center', marginVertical: 10 },
  back: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFBF', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 22 },
  label: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 14 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 13 },
  tabStrip: { flexShrink: 0 },
  panes: { flex: 1, minHeight: 0 },
  white: { color: '#FFFFFF' },
  scroll: { maxHeight: 420, flexGrow: 0, flexShrink: 1 },
  list: { gap: 10 },
  skeleton: { height: 62, borderRadius: 20, backgroundColor: '#FFFFFFB3' },
  notice: { fontFamily: authFonts.semibold, fontSize: 13, color: '#6B4700', borderRadius: 15, padding: 11,
    backgroundColor: '#FDF1D8', overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFBF', borderRadius: 22, padding: 12 },
  photo: { width: 54, height: 54, borderRadius: 14, backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  image: { width: 50, height: 50 },
  tag: { fontFamily: authFonts.bold, color: '#0A6B5E', fontSize: 11, paddingHorizontal: 8, paddingVertical: 4,
    backgroundColor: '#E4F5F1', overflow: 'hidden', borderRadius: 14 },
  action: { minHeight: 50, borderRadius: 25, backgroundColor: '#1111130F', justifyContent: 'center', alignItems: 'center' },
  primary: { backgroundColor: authColors.red },
});
