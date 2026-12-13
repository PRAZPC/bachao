import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType,
  type LayoutChangeEvent } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { TrackingProgress } from './TrackingProgress';
import type { SOSConnection } from '../../app/services/sosStatusPoller';
import type { ReporterStep } from '../../app/services/reporterLive';
import { HomeIcon } from '../home/HomeIcon';
import { ReportSheet } from './ReportSheet';

type Responder = { name: string; role?: string | null };

export function TrackingPanel({
  bottom, onLayout, step, connection, reference, category, art, responder, eta, estimateDetail, detail,
  emergencyNumber, onCall, onSafe, onBack,
}: {
  bottom: number; onLayout?: (event: LayoutChangeEvent) => void;
  step: Exclude<ReporterStep, 'resolved' | 'cancelled'>;
  connection: SOSConnection; reference: string; category: string; art?: ImageSourcePropType;
  responder?: Responder; eta?: number; estimateDetail?: string; detail?: string;
  emergencyNumber: string; onCall: () => void; onSafe: () => void; onBack: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const headline = step === 'arrived' ? 'Your responder has arrived.' :
    step === 'on_the_way' ? 'Your responder is on the way.' : 'Your responder accepted.';
  return (
    <ReportSheet bottom={bottom} onGripPress={() => setCollapsed(value => !value)} onGripLongPress={onBack}
      gripLabel={collapsed ? 'Expand tracking sheet' : 'Collapse tracking sheet'} collapsed={collapsed} onLayout={onLayout}>
      <ScrollView style={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
        {connection !== 'connected' && (
          <View style={styles.notice} accessibilityRole="alert">
            <HomeIcon name="signal" color="#6B4700" />
            <Text style={styles.noticeText}>{connection === 'retrying' ?
              'Live updates paused. Retrying…' : 'Live updates unavailable for this report.'}</Text>
          </View>
        )}
        <TrackingProgress step={step} />
        {step === 'sent' ? (
          <View style={[styles.card, styles.reportCard]}>
            <View style={styles.iconTile}>
              {art ? <Image source={art} resizeMode="contain" fadeDuration={0} style={styles.art} /> :
                <HomeIcon name="warning" size={26} />}
            </View>
            <View style={styles.cardBody}>
              <Text accessibilityRole="header" style={styles.sentTitle}>Finding the nearest help</Text>
              <Text selectable style={styles.muted}>Report received · {reference.slice(0, 8).toUpperCase()}</Text>
              {!!detail && <Text style={styles.muted}>{detail}</Text>}
            </View>
          </View>
        ) : (
          <>
            {step === 'on_the_way' && eta !== undefined && connection === 'connected' ? (
              <View style={styles.heading}>
                <Text style={styles.muted}>Responder arriving in about</Text>
                <Text accessibilityRole="header" style={styles.eta}>{eta}<Text style={styles.etaUnit}> min</Text></Text>
              </View>
            ) : <Text accessibilityRole="header" style={[styles.title, styles.heading]}>{headline}</Text>}
            {responder && (
              <View style={styles.card}>
                <View style={styles.responderTop}>
                  <View style={styles.iconTile}>
                    {art ? <Image source={art} resizeMode="contain" fadeDuration={0} style={styles.art} /> :
                      <HomeIcon name="warning" size={26} />}
                  </View>
                  <View style={styles.cardBody}>
                    <Text style={styles.name}>{category}</Text>
                    <Text style={styles.muted}>Assigned response</Text>
                  </View>
                </View>
                <View style={styles.responder}>
                  <View style={styles.avatar}><HomeIcon name="profile" /></View>
                  <View style={styles.cardBody}>
                    <Text style={styles.name}>{responder.name}</Text>
                    <Text style={styles.muted}>{responder.role || 'Guardian'}</Text>
                  </View>
                </View>
                {!!estimateDetail && connection === 'connected' && <Text style={styles.explanation}>{estimateDetail}</Text>}
              </View>
            )}
          </>
        )}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" style={[styles.action, styles.primary]} onPress={onCall}>
            <HomeIcon name="call" color="#fff" />
            <Text style={[styles.actionText, styles.primaryText]}>{'Call ' + emergencyNumber}</Text>
          </Pressable>

        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="I am safe now" style={styles.safe} onPress={onSafe}>
          <View style={styles.safeDot} />
          <Text style={styles.safeText}>I’m safe now</Text>
        </Pressable>
      </ScrollView>
    </ReportSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12,
    backgroundColor: '#FDF1D8', borderRadius: 16, marginBottom: 10 },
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
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: authColors.soft,
    justifyContent: 'center', alignItems: 'center' },
  explanation: { marginTop: 8, fontFamily: authFonts.body, color: authColors.muted, fontSize: 12.5, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, minHeight: 58, borderRadius: 29, backgroundColor: 'rgba(17,17,19,0.07)',
    flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  primary: { flex: 1.1, backgroundColor: authColors.red },
  actionText: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14.5 },
  primaryText: { color: '#fff' },
  safe: { minHeight: 48, borderRadius: 24, backgroundColor: 'rgba(17,17,19,0.06)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 6 },
  safeDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#3DB58C' },
  safeText: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14 },
});
