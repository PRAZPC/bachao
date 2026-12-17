import { useLayoutEffect, useRef } from 'react';
import { Animated as NativeAnimated, Easing as NativeEasing, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, ReduceMotion, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';
import { ReportSheet } from './ReportSheet';

const tickEntrance = ZoomIn.duration(700).easing(Easing.bezierFn(0.22, 1, 0.36, 1))
  .reduceMotion(ReduceMotion.System);

export function ReportClosureConfirmation({ pending, error, onKeepTracking, onConfirm }: {
  pending: boolean; error: string; onKeepTracking: () => void; onConfirm: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const offset = useRef(new NativeAnimated.Value(0)).current;
  useLayoutEffect(() => {
    offset.setValue(reduced ? 0 : 40);
    if (reduced) return;
    const animation = NativeAnimated.timing(offset, {
      toValue: 0,
      duration: 500,
      easing: NativeEasing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [offset, reduced]);

  return (
    <View style={[styles.scrim, { paddingBottom: bottom + 10 }]} accessibilityViewIsModal
      onAccessibilityEscape={onKeepTracking}>
      <NativeAnimated.View style={[styles.dialog, { transform: [{ translateY: offset }] }]}>
      <Text accessibilityRole="header" style={styles.dialogTitle}>Are you safe now?</Text>
      <Text style={styles.dialogBody}>Confirm only if you no longer need help. This closes your report.</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onKeepTracking} disabled={pending}
          style={[styles.modalButton, styles.keepTracking, pending && styles.pending]}>
          <Text style={styles.keepText}>Keep help coming</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ busy: pending, disabled: pending }}
          onPress={onConfirm} disabled={pending} style={[styles.modalButton, styles.confirm, pending && styles.pending]}>
          <Text style={styles.confirmText}>{pending ? 'Closing report…' : error ? 'Try again' : 'Yes, I’m safe'}</Text>
        </Pressable>
      </View>
      </NativeAnimated.View>
    </View>
  );
}

export function ReportClosed({ state, markedSafe, reference, bottom, onDone }: {
  state: 'resolved' | 'cancelled'; markedSafe: boolean; reference: string; bottom: number; onDone: () => void;
}) {
  if (!markedSafe) {
    const cancelled = state === 'cancelled';
    return (
      <ReportSheet bottom={bottom}>
        <View style={styles.closedRow}>
          <Text accessibilityRole="header" style={styles.dialogTitle}>{cancelled ? 'Cancelled elsewhere' : 'Closed elsewhere'}</Text>
          <Text style={[styles.statusTag, cancelled && styles.cancelledTag]}>{cancelled ? 'Cancelled' : 'Closed'}</Text>
        </View>
        <Text style={styles.dialogBody}>
          {cancelled ? 'This report was cancelled. Nothing more will be sent.' : 'This report is closed. No further action is needed.'}
        </Text>
        <Pressable accessibilityRole="button" onPress={onDone} style={[styles.modalButton, styles.keepTracking]}>
          <Text style={styles.keepText}>Back to Home</Text>
        </Pressable>
      </ReportSheet>
    );
  }
  return (
    <View style={styles.closed}>
      <StatusBar style="light" />
      <Animated.View entering={tickEntrance} style={styles.tick}>
        <HomeIcon name="safe" size={54} color="#0E8F7E" />
      </Animated.View>
      <Text accessibilityRole="header" style={styles.closedTitle}>You’re marked safe.</Text>
      <Text style={styles.closedBody}>{'Report ' + reference.slice(0, 8).toUpperCase() + ' is closed.'}</Text>
      <Pressable accessibilityRole="button" onPress={onDone} style={styles.done}>
        <Text style={styles.doneText}>Back to Home</Text>
        <View style={styles.arrow}><HomeIcon name="next" size={20} color="#fff" /></View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, zIndex: 20, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)', paddingHorizontal: 10 },
  dialog: { backgroundColor: '#fff', borderRadius: 32, padding: 22 },
  dialogTitle: { fontFamily: authFonts.heading, fontSize: 24, lineHeight: 29, color: authColors.ink, marginBottom: 6 },
  dialogBody: { fontFamily: authFonts.body, fontSize: 15, lineHeight: 21, color: authColors.muted, marginBottom: 18 },
  error: { fontFamily: authFonts.semibold, color: '#A8301A', fontSize: 13, lineHeight: 18, marginBottom: 10 },
  actions: { gap: 10 },
  modalButton: { minHeight: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', padding: 10 },
  confirm: { backgroundColor: authColors.soft },
  keepTracking: { backgroundColor: authColors.ink },
  pending: { opacity: 0.6 },
  confirmText: { fontFamily: authFonts.bold, fontSize: 16, color: authColors.ink, textAlign: 'center' },
  keepText: { fontFamily: authFonts.bold, fontSize: 16, color: '#fff', textAlign: 'center' },
  closedRow: { flexDirection: 'row', gap: 8, justifyContent: 'space-between', alignItems: 'center' },
  statusTag: { backgroundColor: '#E4F5F1', color: '#0A6B5E', paddingHorizontal: 9, paddingVertical: 3,
    borderRadius: 16, overflow: 'hidden', fontSize: 11, fontFamily: authFonts.bold },
  cancelledTag: { backgroundColor: '#FDF1D8', color: '#8A5A00' },
  closed: { ...StyleSheet.absoluteFillObject, zIndex: 10, justifyContent: 'center', alignItems: 'center',
    padding: 30, backgroundColor: '#0E8F7E' },
  tick: { width: 110, height: 110, borderRadius: 55, justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#fff', marginBottom: 26 },
  closedTitle: { fontFamily: authFonts.heading, fontSize: 42, textAlign: 'center', lineHeight: 44, color: '#fff' },
  closedBody: { fontFamily: authFonts.body, textAlign: 'center', color: '#fff', opacity: 0.85,
    fontSize: 15, marginTop: 12, marginBottom: 30 },
  done: { borderRadius: 29, backgroundColor: '#fff', minHeight: 58, width: '100%', maxWidth: 356,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 26, paddingRight: 7 },
  doneText: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 16 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: authColors.ink,
    alignItems: 'center', justifyContent: 'center' },
});
