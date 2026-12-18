import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, BackHandler, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { DismissGrip, useSheetDismiss } from '../SheetMotion';
import { Feather } from '@expo/vector-icons';

import { authColors, authFonts } from '../../app/config/authTheme';
import { homeCategories } from '../../app/data/homeEmergencies';
import { useSmsReceipt } from '../../app/hooks/useSmsReceipt';
import ApiClient from '../../app/services/api/client';
import type { ReporterAlert } from '../../app/services/api/sos.service';
import { getIncidentType } from '../../app/utils/smsEncoder';
import { SmsDeliverySteps } from '../reporting/SmsDeliverySteps';
import { AuthReveal } from '../auth/AuthReveal';
import { HomeGlass } from '../home/HomeGlass';
import { useCitizenAlerts } from './useCitizenAlerts';

type Props = {
  open: boolean;
  visible: boolean;
  online: boolean;
  bottom: number;
  reduced: boolean;
  onClose: () => void;
  onTrack: (report: Pick<ReporterAlert, 'reference' | 'type'>) => void;
  onGuardian?: () => void;
  onOrganization?: () => void;
};

type Selection = { kind: 'sms' } | { kind: 'event'; alert: ReporterAlert };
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
  badge: string;
  tone?: 'green' | 'amber';
  type?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const art = category(type)?.image;
  return (
    <Pressable style={styles.row} accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}>
      <View style={styles.photo}>
        {art ? <Image source={art} style={styles.art} resizeMode="contain" /> :
          <Feather name="message-square" size={23} color={authColors.ink} />}
      </View>
      <View style={styles.copy}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.muted}>{subtitle}</Text>
      </View>
      <Badge label={badge} tone={tone} />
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
  open, visible, online, bottom, reduced, onClose, onTrack, onGuardian, onOrganization, session,
}: Props & { session: number }) {
  const { alerts, active, activeFresh, handoff, state, retry } = useCitizenAlerts(visible, online, session);
  const packet = handoff?.packet ?? null;
  const [selection, setSelection] = useState<Selection | null>(null);
  const receipt = useSmsReceipt({ packet: open ? packet : null, online: visible && online, onReceiptChange: ignoreReceipt });
  const saved = alerts !== null || !!active || !!packet;
  const reconnecting = online && state === 'loading' && saved;
  const showActive = !!active;
  const hasRows = !!(alerts?.length || showActive || packet);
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

  const { gesture, slide } = useSheetDismiss(goBack, reduced);

  if (!visible) return null;

  const sheet = (
    <Animated.View style={[styles.anchor, { bottom }, slide]} accessibilityViewIsModal>
      <HomeGlass sheet style={styles.sheet}>
        <DismissGrip gesture={gesture} label={selection ? "Dismiss alert details" : "Dismiss Alerts"} onPress={goBack} />
        <AuthReveal key={selection?.kind ?? "feed"} active reduced={reduced} delay={0} duration={190}
          initialOpacity={0.84} distance={selection ? 8 : -8} style={styles.stageContent}>
        <View style={styles.header}>
          {selection && (
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Alerts"
              onPress={goBack} style={styles.headerAction}>
              <Feather name="chevron-left" size={21} color={authColors.ink} />
            </Pressable>
          )}
          <View style={styles.copy}>
            <Text style={styles.muted}>{event ? shortReference(event.reference) : sms ? 'Alerts' : 'Home'}</Text>
            <Text accessibilityRole="header" style={styles.title}>
              {event ? titles[event.kind] : sms ? 'Latest SMS report' : 'Alerts'}
            </Text>
          </View>
          {sms && <Badge label={receipt.reference ? 'Delivered' : 'Unconfirmed'} tone={receipt.reference ? 'green' : 'amber'} />}
          {!selection && (
            <Pressable accessibilityRole="button" accessibilityLabel="Close Alerts"
              onPress={onClose} style={styles.headerAction}>
              <Feather name="x" size={21} color={authColors.ink} />
            </Pressable>
          )}
        </View>
        {event ? (
          <View style={styles.list}>
            {isOpen(event) ? (
              <>
                <View style={styles.stages}>
                  {stages.map((stage, index) => (
                    <View key={stage} style={styles.stage}>
                      <View style={[styles.segment, index < stagesReached[event.kind] && styles.segmentDone]} />
                      <Text style={styles.step}>{stage}</Text>
                    </View>
                  ))}
                </View>
                {event.kind !== 'received' && <View style={styles.row}>
                  <Image source={category(event.type)?.image} style={styles.art} resizeMode="contain" />
                  <View style={styles.copy}>
                    <Text style={styles.label}>{category(event.type)?.title ?? event.type}</Text>
                    <Text style={styles.muted}>{titles[event.kind]}</Text>
                  </View>
                </View>}
                {!online && <Text style={styles.muted}>Reconnect to open tracking.</Text>}
                <AlertButton text="Open tracking" onPress={() => onTrack(event)} disabled={!online} />
              </>
            ) : (
              <>
                <View style={[styles.row, styles.summary]}>
                  <View style={styles.copy}>
                    <Text style={styles.muted}>Report status</Text>
                    <Text style={styles.label}>{event.status === 'cancelled' ? 'Cancelled' : 'Closed'}</Text>
                  </View>
                  <View style={styles.copy}>
                    <Text style={styles.muted}>{event.kind === 'closed' ? 'When' : 'Update recorded'}</Text>
                    <Text style={styles.label}>{eventDate(event.occurred_at, true)}</Text>
                  </View>
                </View>
                <Text style={styles.muted}>Closed reports are read-only.</Text>
              </>
            )}
          </View>
        ) : sms ? (
          <View style={styles.list}>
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
          </View>
        ) : (
          <>
            <ScrollView horizontal style={styles.roles} contentContainerStyle={styles.roleContent} showsHorizontalScrollIndicator={false}>
              <View style={[styles.chip, styles.selectedChip]}><Text style={[styles.label, styles.selectedLabel]}>Citizen</Text></View>
              {onGuardian && <Pressable accessibilityRole="button" onPress={onGuardian} style={styles.chip}>
                <Text style={styles.label}>Guardian</Text>
              </Pressable>}
              {onOrganization && <Pressable accessibilityRole="button" onPress={onOrganization} style={styles.chip}>
                <Text style={styles.label}>Organization</Text>
              </Pressable>}
            </ScrollView>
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
            {online && state === 'loading' && !saved ? (
              <View accessibilityLabel="Loading alerts" accessible style={styles.list}>
                {[0, 1, 2, 3].map(item => <View key={item} style={styles.skeleton} />)}
              </View>
            ) : hasRows ? (
              <ScrollView style={[styles.feed, reconnecting && styles.dim]} contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}>
                {showActive && <AlertRow title="Resume tracking"
                  subtitle={`${category(active.type)?.title ?? active.type} · ${shortReference(active.reference)} · ${active.status === 'active' ? 'Waiting for a responder' : 'Response in progress'}`}
                  badge={online && activeFresh ? 'Live' : 'Saved'} tone={online && activeFresh ? 'green' : undefined}
                  type={active.type} disabled={!online || !activeFresh} onPress={() => onTrack(active)} />}
                {packet && <AlertRow title="Check SMS report"
                  subtitle={[smsReference && shortReference(smsReference), receipt.reference ? 'Received by Bachao' : 'Delivery unconfirmed'].filter(Boolean).join(' · ')}
                  badge={receipt.reference ? 'Delivered' : 'Unconfirmed'} tone={receipt.reference ? 'green' : 'amber'}
                  type={smsType || undefined} onPress={() => setSelection({ kind: 'sms' })} />}
                {alerts?.map(alert => <AlertRow key={alert.id} title={titles[alert.kind]}
                  subtitle={`${shortReference(alert.reference)} · ${eventDate(alert.occurred_at)}`}
                  type={alert.type} badge="Your report" onPress={() => setSelection({ kind: 'event', alert })} />)}
              </ScrollView>
            ) : alerts !== null && (
              <View style={styles.row}>
                <View style={styles.copy}>
                  <Text style={styles.label}>No alerts yet</Text>
                  <Text style={styles.muted}>Updates on your reports appear here.</Text>
                </View>
              </View>
            )}
          </>
        )}
        </AuthReveal>
      </HomeGlass>
    </Animated.View>
  );

  if (Platform.OS === 'android') return (
    <AuthReveal active reduced={reduced} delay={0} duration={200} style={styles.overlay}>
      <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true} importantForAccessibility="no" />
      {sheet}
    </AuthReveal>
  );

  return (
    <Modal transparent statusBarTranslucent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={goBack}>
      <GestureHandlerRootView style={styles.modalRoot}>{sheet}</GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  stageContent: { flexShrink: 1, minHeight: 0 },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 20 },
  anchor: { position: 'absolute', top: 56, left: 10, right: 10, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '100%', borderRadius: 32, paddingHorizontal: 14, paddingBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  headerAction: { height: 48, width: 48, borderRadius: 24, backgroundColor: '#FFFFFFBF', borderWidth: 1, borderColor: '#11111314',
    alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: authFonts.heading, fontSize: 20, color: authColors.ink },
  roles: { flexGrow: 0, marginBottom: 10 },
  roleContent: { gap: 7 },
  chip: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#11111314', borderRadius: 24, paddingHorizontal: 14, paddingVertical: 9 },
  selectedChip: { backgroundColor: authColors.ink, borderColor: authColors.ink },
  selectedLabel: { color: '#FFFFFF' },
  feed: { flexGrow: 0, flexShrink: 1, maxHeight: 300 },
  list: { gap: 10 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#FFFFFFBF', borderRadius: 22,
    borderWidth: 1, borderColor: '#11111314', padding: 12 },
  label: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 14 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 16 },
  art: { width: 50, height: 50 },
  photo: { width: 54, height: 54, borderRadius: 14, backgroundColor: '#EFEDE8', alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#FFF1E6', color: '#B4470F', paddingHorizontal: 9, paddingVertical: 3,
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
  summary: { alignItems: 'flex-start' },
  button: { minHeight: 54, borderRadius: 27, backgroundColor: authColors.red, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontFamily: authFonts.semibold, color: '#FFFFFF', fontSize: 15 },
});
