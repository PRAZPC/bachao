import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import IncidentMap from '../IncidentMap';
import { LiveLocationService } from '../../app/services/api/liveLocation';

import { authColors, authFonts } from '../../app/config/authTheme';
import { homeCategories } from '../../app/data/homeEmergencies';
import { useSmsReceipt } from '../../app/hooks/useSmsReceipt';
import ApiClient from '../../app/services/api/client';
import type { ReporterAlert } from '../../app/services/api/sos.service';
import { getIncidentType } from '../../app/utils/smsEncoder';
import { SmsDeliverySteps } from '../reporting/SmsDeliverySteps';
import { HomeTabPane } from '../home/HomeTabPane';
import { useCitizenAlerts } from './useCitizenAlerts';

type Props = {
  open: boolean;
  visible: boolean;
  online: boolean;
  focused: boolean;
  reduced: boolean;
  onClose: () => void;
  onTrack: (report: Pick<ReporterAlert, 'reference' | 'type'>) => void;
  onGuardian?: () => void;
  onOrganization?: () => void;
};

type Selection = { kind: 'sms' } | { kind: 'event'; alert: ReporterAlert } | { kind: 'location'; id: number };
const titles = { received: 'Report received', accepted: 'Responder accepted', arrived: 'Responder arrived', closed: 'Report closed' };
const stages = ['Sent', 'Accepted', 'On the way', 'Arrived'];
const stagesReached = { received: 1, accepted: 2, arrived: 4, closed: 4 };
const ignoreReceipt = () => {};

function category(type?: string) {
  return homeCategories.find(item => getIncidentType(item.code).apiType === type);
}

function shortReference(reference: string) {
  return reference.slice(0, 8).toUpperCase();
}

function eventDate(value: string, time = false) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function isOpen(alert: ReporterAlert) {
  return alert.status === 'active' || alert.status === 'in_progress';
}

function Badge({ label, tone }: { label: string; tone?: 'green' | 'amber' }) {
  return <Text style={[styles.badge, tone === 'green' && styles.green, tone === 'amber' && styles.amber]}>{label}</Text>;
}

function AlertRow({ title, subtitle, badge, tone, type, onPress, disabled }: {
  title: string;
  subtitle: string;
  badge?: string;
  tone?: 'green' | 'amber';
  type?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const art = category(type)?.image;
  return (
    <Pressable style={[styles.feedCard, disabled && styles.dim]} android_ripple={{ color: '#EFEDE8' }}
      accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}>
      {({ pressed }) => (
        <View style={[styles.feedRow, pressed && styles.feedRowPressed]}>
          <View style={styles.photo}>
            {art ? <Image source={art} style={styles.art} resizeMode="contain" /> :
              <Feather name="message-square" size={23} color={authColors.ink} />}
          </View>
          <View style={styles.copy}>
            <Text style={styles.label}>{title}</Text>
            <Text style={styles.muted}>{subtitle}</Text>
          </View>
          {badge && <Badge label={badge} tone={tone} />}
        </View>
      )}
    </Pressable>
  );
}

function AlertButton({ text, onPress, disabled }: { text: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[styles.button, disabled && styles.dim]}>
      <Text style={styles.buttonLabel}>{text}</Text>
    </Pressable>
  );
}

export function CitizenAlerts(props: Props) {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  return <AlertsSheet key={session} session={session} {...props} />;
}

function AlertsSheet({
  open, visible, online, focused, reduced, onClose, onTrack, onGuardian, onOrganization, session,
}: Props & { session: number }) {
  const { alerts, active, activeFresh, handoff, state, retry } = useCitizenAlerts(open && focused, online, session);
  const packet = handoff?.packet ?? null;
  const [selection, setSelection] = useState<Selection | null>(null);
  const receipt = useSmsReceipt({ packet: open ? packet : null, online: open && focused && online, onReceiptChange: ignoreReceipt });
  const saved = alerts !== null || !!active || !!packet;
  const reconnecting = online && state === 'loading' && saved;
  const showActive = !!active;
  const showRoles = !!(onGuardian || onOrganization);
  const incoming = useQuery({
    queryKey: ['live-location', 'received', session], queryFn: LiveLocationService.received,
    enabled: open && focused && online, refetchInterval: open && focused && online ? 12_000 : false, retry: false,
  });
  const shares = online && incoming.isSuccess ? incoming.data.shares : [];
  const selectedShare = selection?.kind === 'location' ? shares.find(item => item.id === selection.id) : undefined;
  const hasRows = !!(alerts?.length || showActive || packet || shares.length);
  const event = selection?.kind === 'event'
    ? alerts?.find(alert => alert.id === selection.alert.id) ?? selection.alert
    : null;
  const sms = selection?.kind === 'sms';
  const packetParts = packet?.match(/^(?:SMS|SOS)-([MPFGNA])-[A-Z0-9]+-([A-Z0-9]{2,8})(?:-[A-Z0-9]+)?$/i);
  const smsType = packetParts && getIncidentType(packetParts[1].toUpperCase()).apiType;
  const smsReference = receipt.reference || packetParts?.[2];

  const goBack = useCallback(() => {
    if (selection) setSelection(null);
    else onClose();
  }, [onClose, selection]);

  useEffect(() => {
    if (!open) setSelection(null);
  }, [open]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !visible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => back.remove();
  }, [goBack, visible]);

  if (!open) return null;

  return (
    <View style={styles.panel} pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>
      <HomeTabPane name="alerts-detail" active={!!selection} reduced={reduced} keepLayout>
        {selection && <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Alerts"
            onPress={goBack} style={styles.headerAction}>
            <Feather name="chevron-left" size={21} color={authColors.ink} />
          </Pressable>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.title}>
              {selection.kind === 'location' ? 'Shared location' : event ? titles[event.kind] : 'Latest SMS report'}
            </Text>
          </View>
          {sms && <Badge label={receipt.reference ? 'Delivered' : 'Unconfirmed'} tone={receipt.reference ? 'green' : 'amber'} />}
        </View>}
        {selection?.kind === 'location' ? (
          <ScrollView style={styles.feed} contentContainerStyle={styles.list}>
            {selectedShare ? <>
              <Text style={styles.label}>{selectedShare.sender}</Text>
              <Text style={styles.muted}>{selectedShare.active && Date.now() - Date.parse(selectedShare.updated_at) < 60_000
                ? 'Sharing live location' : 'Last shared position'} · {eventDate(selectedShare.updated_at, true)}</Text>
              <IncidentMap height={196} pins={[{ id: String(selectedShare.id), lat: selectedShare.latitude,
                lng: selectedShare.longitude, kind: 'incident' }]}
                view={{ lat: selectedShare.latitude, lng: selectedShare.longitude, zoom: 15, token: selectedShare.id }} />
            </> : <Text style={styles.muted}>{online ? 'This location is no longer available.' : 'Reconnect to see the shared location.'}</Text>}
          </ScrollView>
        ) : event ? (
          <ScrollView style={styles.feed} contentContainerStyle={styles.list}>
            {isOpen(event) ? (
              <>
                <ReportSummary alert={event} />
                <View style={styles.stages}>
                  {stages.map((stage, index) => (
                    <View key={stage} style={styles.stage}>
                      <View style={[styles.segment, index < stagesReached[event.kind] && styles.segmentDone]} />
                      <Text style={styles.step}>{stage}</Text>
                    </View>
                  ))}
                </View>
                {!online && <Text style={styles.muted}>Reconnect to open tracking.</Text>}
                <AlertButton text="Open tracking" onPress={() => onTrack(event)} disabled={!online} />
              </>
            ) : <ReportSummary alert={event} readOnly />}
          </ScrollView>
        ) : sms ? (
          <ScrollView style={styles.feed} contentContainerStyle={styles.list}>
            <SmsDeliverySteps
              stage={receipt.reference ? 'delivered' : handoff?.state === 'reported-sent' ? 'reported-sent' : 'waiting'}
              reportedByUser={handoff?.state === 'reported-sent'}
            />
            {!!receipt.reference && <Text selectable style={styles.label}>Report reference: {receipt.reference}</Text>}
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              {!online ? 'We’ll check when your connection returns.' :
                receipt.checking ? 'Checking for your report…' :
                receipt.failed ? 'Could not refresh. Try again.' :
                receipt.statusLabel || (receipt.reference ? 'Received by Bachao.' : 'No matching receipt yet. If you sent the text, you can check again.')}
            </Text>
            <AlertButton text="Check again" onPress={receipt.checkAgain} disabled={!online || receipt.checking} />
          </ScrollView>
        ) : null}
      </HomeTabPane>
      <HomeTabPane name="alerts-feed" active={!selection} reduced={reduced} keepLayout>
        <View style={styles.feedBody}>
          {showRoles && (
            <ScrollView horizontal style={styles.roles} contentContainerStyle={styles.roleContent} showsHorizontalScrollIndicator={false}>
              <View style={[styles.chip, styles.selectedChip]}><Text style={[styles.label, styles.selectedLabel]}>Citizen</Text></View>
              {onGuardian && <Pressable accessibilityRole="button" onPress={onGuardian} style={styles.chip}>
                <Text style={styles.label}>Guardian</Text>
              </Pressable>}
              {onOrganization && <Pressable accessibilityRole="button" onPress={onOrganization} style={styles.chip}>
                <Text style={styles.label}>Organization</Text>
              </Pressable>}
            </ScrollView>
          )}
          {(!online || reconnecting || state === 'failed') && <View style={[styles.notice, online && state === 'failed' && styles.error]}>
            {reconnecting ? <ActivityIndicator size="small" color="#6B4700" /> :
              <Feather name={online ? 'alert-triangle' : 'wifi-off'} size={18} color="#6B4700" />}
            <Text accessibilityLiveRegion="polite" style={[styles.copy, styles.noticeText, styles.noticeCopy]}>
              {!online ? saved ? 'You’re offline. Showing saved alerts.' : 'You’re offline. Reconnect to see your alerts.' :
                reconnecting ? 'Reconnecting…' : 'Couldn’t refresh.'}
            </Text>
            {online && state === 'failed' && <Pressable accessibilityRole="button" onPress={retry} style={styles.retryAction}>
              <Text style={[styles.noticeText, styles.retry]}>Retry</Text>
            </Pressable>}
          </View>}
          {online && incoming.isError && <View style={[styles.notice, styles.error]}>
            <Text style={[styles.copy, styles.noticeText, styles.noticeCopy]}>Couldn’t refresh shared locations.</Text>
            <Pressable accessibilityRole="button" onPress={() => void incoming.refetch()} style={styles.retryAction}>
              <Text style={[styles.noticeText, styles.retry]}>Retry</Text>
            </Pressable>
          </View>}
          {online && state === 'loading' && !saved ? (
            <View accessibilityLabel="Loading alerts" accessible style={styles.list}>
              {[0, 1, 2, 3].map(item => <View key={item} style={styles.skeleton} />)}
            </View>
          ) : hasRows ? (
            <ScrollView style={[styles.feed, reconnecting && styles.dim]} contentContainerStyle={styles.feedItems}
              showsVerticalScrollIndicator={false}>
              {shares.map(share => <AlertRow key={'location-' + share.id} title={share.sender + ' shared a location'}
                subtitle={share.active && Date.now() - Date.parse(share.updated_at) < 60_000 ? 'Live location' : 'Last shared position'}
                onPress={() => setSelection({ kind: 'location', id: share.id })} />)}
              {showActive && <AlertRow title="Resume tracking"
                subtitle={`${category(active.type)?.title ?? active.type} · ${shortReference(active.reference)} · ${active.status === 'active' ? 'Waiting for a responder' : 'Response in progress'}`}
                badge={online && activeFresh ? 'Live' : 'Saved'} tone={online && activeFresh ? 'green' : undefined}
                type={active.type} disabled={!online || !activeFresh} onPress={() => onTrack(active)} />}
              {packet && <AlertRow title="Check SMS report"
                subtitle={[smsReference && shortReference(smsReference), receipt.reference ? 'Received by Bachao' : 'Delivery unconfirmed'].filter(Boolean).join(' · ')}
                badge={receipt.reference ? 'Delivered' : 'Unconfirmed'} tone={receipt.reference ? 'green' : 'amber'}
                type={smsType || undefined} onPress={() => setSelection({ kind: 'sms' })} />}
              {alerts?.map(alert => <AlertRow key={alert.id} title={titles[alert.kind]}
                subtitle={`${category(alert.type)?.title ?? alert.type} · ${eventDate(alert.occurred_at)}`}
                type={alert.type} onPress={() => setSelection({ kind: 'event', alert })} />)}
            </ScrollView>
          ) : alerts !== null && (
            <View style={styles.row}>
              <View style={styles.copy}>
                <Text style={styles.label}>No alerts yet</Text>
                <Text style={styles.muted}>Updates on your reports appear here.</Text>
              </View>
            </View>
          )}
        </View>
      </HomeTabPane>
    </View>
  );
}

function ReportSummary({ alert, readOnly }: { alert: ReporterAlert; readOnly?: boolean }) {
  const emergency = category(alert.type);
  return (
    <View style={styles.summaryCard}>
      <View style={styles.summaryHeading}>
        {emergency && <Image source={emergency.image} style={styles.art} resizeMode="contain" />}
        <View style={styles.copy}>
          <Text style={styles.label}>{emergency?.title ?? alert.type}</Text>
          <Text style={styles.muted}>{"Report " + shortReference(alert.reference)}</Text>
        </View>
      </View>
      <View style={styles.summaryMeta}>
        <View style={styles.copy}>
          <Text style={styles.muted}>Updated</Text>
          <Text style={styles.label}>{eventDate(alert.occurred_at, true)}</Text>
        </View>
        {readOnly && <Badge label={alert.status === 'cancelled' ? 'Cancelled' : 'Closed'} />}
      </View>
      {readOnly && <Text style={styles.muted}>Closed reports are read-only.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 0 },
  header: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  headerAction: { height: 48, width: 48, borderRadius: 24, backgroundColor: '#FFFFFFBF', borderWidth: 1, borderColor: '#11111314',
    alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: authFonts.heading, fontSize: 22, letterSpacing: -0.44, color: authColors.ink },
  roles: { flexGrow: 0, marginBottom: 10 },
  roleContent: { gap: 7 },
  chip: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#11111314', borderRadius: 24, paddingHorizontal: 14, minHeight: 48, justifyContent: 'center' },
  selectedChip: { backgroundColor: '#FFF1EB', borderColor: '#F2D3C8' },
  selectedLabel: { color: '#943921' },
  feed: { flexGrow: 0, flexShrink: 1 },
  list: { gap: 10 },
  feedBody: { flex: 1, minHeight: 0, paddingTop: 10 },
  feedItems: { gap: 7, paddingBottom: 4 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#FFFFFFBF', borderRadius: 22,
    borderWidth: 1, borderColor: '#11111314', padding: 12 },
  feedCard: { backgroundColor: '#FFFFFFDB', borderRadius: 18, borderWidth: 1, borderColor: authColors.line, overflow: 'hidden' },
  feedRow: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 64, padding: 10 },
  feedRowPressed: { backgroundColor: '#EFEDE8' },
  summaryCard: { backgroundColor: '#FFFFFFBF', borderRadius: 22, borderWidth: 1, borderColor: authColors.line, padding: 12, gap: 8 },
  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: authColors.line },
  label: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 14 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 16 },
  art: { width: 42, height: 42 },
  photo: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#EFEDE8', alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#EFEDE8', color: authColors.ink, paddingHorizontal: 9, paddingVertical: 3,
    fontFamily: authFonts.semibold, fontSize: 11 },
  green: { backgroundColor: '#E4F5F1', color: '#0A6B5E' },
  amber: { backgroundColor: '#FDF1D8', color: '#8A5A00' },
  skeleton: { height: 62, borderRadius: 20, backgroundColor: '#FFFFFFB3' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16,
    backgroundColor: '#FDF1D8', marginBottom: 10 },
  noticeCopy: { flex: 1 },
  noticeText: { fontFamily: authFonts.semibold, fontSize: 12.5, color: '#6B4700' },
  error: { backgroundColor: '#FBE1DA' },
  retryAction: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  retry: { textDecorationLine: 'underline' },
  dim: { opacity: 0.5 },
  stages: { flexDirection: 'row', gap: 6 },
  stage: { flex: 1, gap: 6 },
  segment: { height: 8, borderRadius: 5, backgroundColor: '#11111317' },
  segmentDone: { backgroundColor: authColors.red },
  step: { fontFamily: authFonts.semibold, fontSize: 11, color: authColors.muted },
  button: { minHeight: 54, borderRadius: 27, backgroundColor: authColors.red, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontFamily: authFonts.semibold, color: '#FFFFFF', fontSize: 15 },
});
