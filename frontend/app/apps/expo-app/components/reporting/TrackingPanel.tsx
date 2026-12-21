import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { TrackingProgress } from './TrackingProgress';
import type { SOSConnection } from '../../app/services/sosStatusPoller';
import type { ReporterStep } from '../../app/services/reporterLive';
import { HomeIcon } from '../home/HomeIcon';
import { TrackingDrawer } from './ReportSheet';

type Responder = {
  name?: string | null; role?: string | null; verified?: boolean;
  vehicle?: string | null; plate?: string | null; assignmentReason?: string | null;
};

export function TrackingPanel({
  bottom, reduced, onHeightChange, step, connection, restored, lastPosition, stalePosition = false, positionExpired = false, directionOnly = false, reference, art, responder, eta, estimateDetail, detail,
  emergencyNumber, onCall, onCallResponder, callingResponder, onSafe, onBack, onShare, onRetry, rechecking, closureError, closingReport, onRetryClosure, onKeepTracking,
}: {
  bottom: number; reduced: boolean; onHeightChange: (height: number) => void;
  step: Exclude<ReporterStep, 'resolved' | 'cancelled'>;
  connection: SOSConnection; restored: boolean; lastPosition: boolean; stalePosition?: boolean; positionExpired?: boolean; directionOnly?: boolean; reference: string; art?: ImageSourcePropType;
  responder?: Responder; eta?: number; estimateDetail?: string; detail?: string;
  closureError: string; closingReport: boolean; onRetryClosure: () => void; onKeepTracking: () => void;
  emergencyNumber: string; onCall?: () => void; onCallResponder?: () => void; callingResponder?: boolean; onShare?: () => void; onSafe: () => void; onBack: () => void; onRetry: () => void; rechecking: boolean;
}) {
  const interrupted = connection !== 'connected' || stalePosition || positionExpired;
  const routeHint = directionOnly ? <Text style={[styles.muted, styles.heading]}>Dashed line shows direction only.</Text> : null;
  const headline = step === 'arrived' ? 'Your responder has arrived.' :
    step === 'on_the_way' ? (interrupted ? 'Your responder was on the way.' : 'Your responder is on the way.') :
      'Your responder is coming.';
  if (closureError) {
    return (
      <TrackingDrawer bottom={bottom} reduced={reduced} onHeightChange={onHeightChange} onGripLongPress={onKeepTracking}>
        <View style={[styles.notice, styles.errorNotice]} accessibilityRole="alert">
          <HomeIcon name="warning" color="#8A2412" />
          <Text style={[styles.noticeText, styles.errorText]}>{closureError}</Text>
        </View>
        <TrackingProgress step={step} />
        {routeHint}
        <Text accessibilityRole="header" style={[styles.title, styles.heading]}>
          {step === 'sent' ? 'Report received' : headline}
        </Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={closingReport}
            accessibilityState={{ disabled: closingReport, busy: closingReport }}
            style={[styles.action, styles.primary]} onPress={onRetryClosure}>
            <Text style={[styles.actionText, styles.primaryText]}>{closingReport ? 'Closing…' : 'Try again'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={closingReport} accessibilityState={{ disabled: closingReport }}
            style={styles.action} onPress={onKeepTracking}>
            <Text style={styles.actionText}>Keep help coming</Text>
          </Pressable>
        </View>
      </TrackingDrawer>
    );
  }
  if (connection === 'unavailable') {
    return (
      <TrackingDrawer bottom={bottom} reduced={reduced} onHeightChange={onHeightChange} onGripLongPress={onBack}>
        <View style={[styles.notice, styles.errorNotice]}>
          <HomeIcon name="warning" color="#8A2412" />
          <Text accessibilityLiveRegion="polite" style={[styles.noticeText, styles.errorText]}>
            We can’t load this report right now.
          </Text>
        </View>
        <Text accessibilityRole="header" style={[styles.title, styles.heading]}>Report unavailable</Text>
        {step !== 'sent' && <Text style={[styles.muted, styles.heading]}>Last reported status · {headline}</Text>}
        {routeHint}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={rechecking} accessibilityState={{ busy: rechecking, disabled: rechecking }}
            style={[styles.action, styles.primary]} onPress={onRetry}>
            <Text style={[styles.actionText, styles.primaryText]}>{rechecking ? 'Checking…' : 'Try again'}</Text>
          </Pressable>
          {onCall && <Pressable accessibilityRole="button" style={styles.action} onPress={onCall}>
            <HomeIcon name="call" /><Text style={styles.actionText}>{'Call ' + emergencyNumber}</Text>
          </Pressable>}
        </View>
      </TrackingDrawer>
    );
  }
  return (
    <TrackingDrawer bottom={bottom} reduced={reduced} onHeightChange={onHeightChange} onGripLongPress={onBack}>
      {restored && <View style={[styles.notice, styles.restoredNotice]}>
        <HomeIcon name="safe" color="#0A6B5E" />
        <Text accessibilityLiveRegion="polite" style={[styles.noticeText, styles.restoredText]}>Updates restored</Text>
      </View>}
      {interrupted && (
        <View style={styles.notice} accessibilityRole="alert">
          <HomeIcon name="signal" color="#6B4700" />
          <Text style={styles.noticeText}>{positionExpired ?
            'The last responder location is over 5 minutes old. We’ve hidden it from the map.' :
            stalePosition && connection === 'connected' ?
            'No responder location updates for 2 minutes. The grey marker shows the last known position.' :
            connection === 'stale' ? lastPosition
              ? 'No updates for 2 minutes. The grey marker shows the last known position.'
              : 'No updates for 2 minutes. Still trying to reconnect.'
              : 'Live updates paused. Retrying…'}</Text>
        </View>
      )}
      <TrackingProgress step={step} />
      {routeHint}
      {step === 'sent' ? (
        <View style={[styles.card, styles.reportCard]}>
          <View style={styles.iconTile}>
            {art ? <Image source={art} resizeMode="contain" fadeDuration={0} style={styles.art} /> :
              <HomeIcon name="warning" size={26} />}
          </View>
          <View style={styles.cardBody}>
            <Text accessibilityRole="header" style={styles.sentTitle}>Report received</Text>
            <Text selectable style={styles.muted}>{reference.slice(0, 8).toUpperCase()}</Text>
            {!!detail && <Text style={styles.muted}>{detail}</Text>}
          </View>
        </View>
      ) : (
        <>
          {step === 'on_the_way' && eta !== undefined && !interrupted ? (
            <View style={styles.heading}>
              <Text style={styles.muted}>Responder arriving in about</Text>
              <Text accessibilityRole="header" style={styles.eta}>{eta}<Text style={styles.etaUnit}> min</Text></Text>
            </View>
          ) : <Text accessibilityRole="header" style={[styles.title, styles.heading]}>{headline}</Text>}
          {(connection === 'stale' || stalePosition || positionExpired) && <Text style={[styles.muted, styles.heading]}>Arrival estimate paused.</Text>}
          {responder && (
            <View style={styles.card}>
              <View style={styles.responderTop}>
                <View style={styles.iconTile}>
                  {art ? <Image source={art} resizeMode="contain" fadeDuration={0} style={styles.art} /> :
                    <HomeIcon name="warning" size={26} />}
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.name}>{responder.vehicle?.trim() || 'Vehicle not provided'}</Text>
                  {!!responder.plate?.trim() && <Text style={[styles.muted, styles.plate]}>{responder.plate.trim()}</Text>}
                </View>
              </View>
              <View style={styles.responder}>
                <View style={styles.avatar}><HomeIcon name="profile" /></View>
                <View style={styles.cardBody}>
                  <View style={styles.responderName}>
                    <Text style={styles.name}>{responder.name?.trim() || 'Responder'}</Text>
                    {responder.verified === false && <Text style={styles.unverified}>Unverified</Text>}
                  </View>
                  <Text style={styles.muted}>{responder.role?.trim() || 'Qualification not provided'}</Text>
                </View>
              </View>
              <Text style={styles.explanation}>{responder.assignmentReason?.trim() || 'Assignment reason not provided.'}</Text>
              {!!estimateDetail && !interrupted && <Text style={styles.explanation}>{estimateDetail}</Text>}
              {!onCallResponder && <Text style={styles.explanation}>No direct number for this responder.</Text>}
              {onCallResponder && onCall && <Pressable accessibilityRole="button" onPress={onCall} style={styles.emergencyLink}>
                <Text style={styles.actionText}>{'Call ' + emergencyNumber}</Text>
              </Pressable>}
            </View>
          )}
        </>
      )}
      <View style={styles.actions}>
        {(connection === 'retrying' || connection === 'stale' || positionExpired) &&
          <Pressable accessibilityRole="button" disabled={rechecking}
            accessibilityState={{ disabled: rechecking, busy: rechecking }} style={styles.action} onPress={onRetry}>
            <Text style={styles.actionText}>{rechecking ? 'Checking…' : 'Try again'}</Text>
          </Pressable>}
        {onCallResponder ? <Pressable accessibilityRole="button" disabled={callingResponder}
          accessibilityState={{ disabled: !!callingResponder, busy: !!callingResponder }}
          style={[styles.action, styles.primary]} onPress={onCallResponder}>
          <HomeIcon name="call" color="#fff" />
          <Text style={[styles.actionText, styles.primaryText]}>{callingResponder ? 'Opening…' : 'Call responder'}</Text>
        </Pressable> : onCall && <Pressable accessibilityRole="button" style={[styles.action, styles.primary]} onPress={onCall}>
          <HomeIcon name="call" color="#fff" />
          <Text style={[styles.actionText, styles.primaryText]}>{'Call ' + emergencyNumber}</Text>
        </Pressable>}

        {onShare && <Pressable accessibilityRole="button" style={styles.action} onPress={onShare}>
          <Text style={styles.actionText}>Share live location</Text>
        </Pressable>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="I am safe now" style={styles.safe} onPress={onSafe}>
        <Text style={styles.safeText}>I’m safe now</Text>
      </Pressable>
    </TrackingDrawer>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12,
    backgroundColor: '#FDF1D8', borderRadius: 14, marginBottom: 10 },
  restoredNotice: { backgroundColor: '#E1F3EE' },
  restoredText: { color: '#0A6B5E' },
  errorNotice: { backgroundColor: '#FBE1DA' },
  errorText: { color: '#8A2412' },
  noticeText: { flex: 1, fontFamily: authFonts.semibold, fontSize: 12.5, color: '#6B4700' },
  card: { padding: 12, borderWidth: 1, borderColor: authColors.line, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.8)', marginBottom: 10 },
  reportCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconTile: { width: 60, height: 60, borderRadius: 20, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center' },
  art: { width: 58, height: 58 },
  cardBody: { flex: 1, minWidth: 0 },
  sentTitle: { fontFamily: authFonts.heading, fontSize: 20, lineHeight: 24, color: authColors.ink, marginBottom: 2 },
  heading: { marginBottom: 10 },
  title: { fontFamily: authFonts.heading, fontSize: 22, lineHeight: 27, color: authColors.ink },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
  name: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 15, lineHeight: 21 },
  eta: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 48, lineHeight: 50, letterSpacing: -2 },
  etaUnit: { fontSize: 18, letterSpacing: 0 },
  responderTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  responder: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1,
    borderTopColor: authColors.line, paddingTop: 9 },
  responderName: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  unverified: { fontFamily: authFonts.semibold, color: '#8A5A00', backgroundColor: '#FDF1D8',
    borderRadius: 13, paddingVertical: 3, paddingHorizontal: 8, fontSize: 11, overflow: 'hidden' },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: authColors.soft,
    justifyContent: 'center', alignItems: 'center' },
  plate: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 6, borderRadius: 5,
    backgroundColor: authColors.soft, overflow: 'hidden' },
  emergencyLink: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
  explanation: { marginTop: 8, fontFamily: authFonts.body, color: authColors.muted, fontSize: 12.5, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 58, borderRadius: 29, backgroundColor: 'rgba(17,17,19,0.07)',
    flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  primary: { flex: 1.1, backgroundColor: authColors.red },
  actionText: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14.5 },
  primaryText: { color: '#fff' },
  safe: { minHeight: 48, borderRadius: 24, backgroundColor: 'rgba(17,17,19,0.06)',
    justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  safeText: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14.5 },
});
