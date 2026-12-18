import React, { useCallback, useRef, useState } from 'react';
import { AppState, BackHandler, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing, FadeInUp, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { DismissGrip, useSheetDismiss } from './SheetMotion';
import { useFocusEffect } from 'expo-router';
import { Button } from './ui';
import { HomeIcon } from './home/HomeIcon';
import { authColors, authFonts } from '../app/config/authTheme';
import { colors, radius, spacing, typography } from '../app/config/theme';

const holdDurationMs = 1000;

type Phase = 'idle' | 'holding' | 'confirm' | 'queued' | 'submitting';

function foreground() {
  if (Platform.OS === 'web') {
    return typeof document !== 'undefined' && document.visibilityState !== 'hidden';
  }
  return AppState.currentState === 'active';
}

export default function SosSendControl({ onSend, appearance, prepareSms = false }: {
  onSend: () => Promise<void>; appearance?: 'home'; prepareSms?: boolean;
}) {
  const home = appearance === 'home';
  const holdLabel = prepareSms ? 'Hold to prepare SMS' : 'Hold to send SOS';
  const [phase, setPhase] = useState<Phase>('idle');
  const current = useRef<Phase>('idle');
  const focused = useRef(false);
  const holdProgress = useSharedValue(0);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: holdProgress.value }] }));
  const [feedback, setFeedback] = useState('');
  const [seconds, setSeconds] = useState(5);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);

  const transition = useCallback((next: Phase) => {
    generation.current += 1;
    if (timer.current !== null) {
      if (current.current === 'holding') clearTimeout(timer.current);
      else clearInterval(timer.current);
    }
    timer.current = null;
    cancelAnimation(holdProgress);
    holdProgress.value = 0;
    current.current = next;
    setPhase(next);
  }, [holdProgress]);

  const cancel = useCallback(() => transition('idle'), [transition]);
  const reduced = useReducedMotion();
  const { gesture, slide } = useSheetDismiss(cancel, reduced, phase === 'confirm');

  const undo = useCallback(() => {
    cancel();
    setFeedback('Cancelled. Your draft is kept.');
  }, [cancel]);

  const handleBack = useCallback(() => {
    if (current.current === 'queued') {
      undo();
      return true;
    }
    if (current.current === 'confirm') {
      cancel();
      return true;
    }
    return false;
  }, [cancel, undo]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') cancel();
    });
    const back = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', handleBack) : undefined;
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const visibilityChanged = () => { if (!foreground()) cancel(); };
    if (web) document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      focused.current = false;
      sub.remove();
      back?.remove();
      if (web) document.removeEventListener('visibilitychange', visibilityChanged);
      cancel();
    };
  }, [cancel, handleBack]));

  function queue() {
    if (!focused.current || !foreground()) return cancel();
    if (current.current !== 'holding' && current.current !== 'confirm') return;
    if (prepareSms) {
      transition('submitting');
      const submission = generation.current;
      void onSend().finally(() => {
        if (submission === generation.current) cancel();
      });
      return;
    }
    transition('queued');
    setSeconds(5);
    const ticket = generation.current;
    const deadline = Date.now() + 5000;
    timer.current = setInterval(() => {
      if (ticket !== generation.current) return;
      if (!focused.current || !foreground()) return cancel();
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        setSeconds(Math.ceil(remaining / 1000));
        return;
      }
      transition('submitting');
      const submission = generation.current;
      void onSend().finally(() => {
        if (submission === generation.current) cancel();
      });
    }, 100);
  }

  function startHold() {
    if (current.current !== 'idle' || !focused.current || !foreground()) return;
    setFeedback('');
    transition('holding');
    holdProgress.value = reduced ? 1 : withTiming(1, { duration: holdDurationMs, easing: Easing.linear });
    const ticket = generation.current;
    timer.current = setTimeout(() => {
      if (ticket === generation.current) queue();
    }, holdDurationMs);
  }

  if (home && (phase === 'confirm' || phase === 'queued')) return (
    <Modal transparent statusBarTranslucent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={handleBack}>
      {phase === 'queued' ? (
        <View style={styles.toast}>
          <Text accessibilityLiveRegion="polite" style={styles.toastLabel}>Sending SOS in {seconds} seconds</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel send" style={styles.undo} onPress={undo}>
            <Text style={styles.alternateLabel}>Undo</Text>
          </Pressable>
          <View pointerEvents="none" style={[styles.countdownBar, { width: `${seconds * 20}%` }]} />
        </View>
      ) : (
        <GestureHandlerRootView style={styles.modalFrame}>
          <Pressable accessible={false} onPress={cancel} style={StyleSheet.absoluteFill} />
          <Animated.View style={[styles.dialog, slide]} entering={reduced ? undefined : FadeInUp.duration(190)} accessibilityViewIsModal>
            <DismissGrip gesture={gesture} label="Dismiss confirmation" onPress={cancel} />
            <Text accessibilityRole="header" style={styles.dialogTitle}>{prepareSms ? 'Prepare SMS now?' : 'Send SOS now?'}</Text>
            <Text style={styles.dialogBody}>
              {prepareSms ? 'For when you can’t hold the button. You still tap Send in Messages.' :
                'For when you can’t hold the button. You’ll have 5 seconds to cancel.'}
            </Text>
            <Pressable accessibilityRole="button" onPress={queue} style={styles.primary}>
              <Text style={styles.homeLabel}>{prepareSms ? 'Prepare SMS' : 'Send SOS'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={cancel} style={styles.alternate}>
              <Text style={styles.alternateLabel}>Back to review</Text>
            </Pressable>
          </Animated.View>
        </GestureHandlerRootView>
      )}
    </Modal>
  );
  if (phase === 'queued') return (
    <View style={styles.stack}>
      <Text style={styles.text}>Sending SOS in {seconds} seconds</Text>
      <Button label="Cancel send" onPress={cancel} fullWidth />
    </View>
  );
  if (phase === 'confirm') return (
    <View style={styles.stack}>
      <Text style={styles.text}>{prepareSms ? 'Prepare this report in Messages?' : 'Send this SOS? You’ll have five seconds to cancel.'}</Text>
      <Button label={prepareSms ? 'Prepare SMS' : 'Confirm SOS'} onPress={queue} fullWidth />
      <Button label="Keep reviewing" variant="ghost" onPress={cancel} fullWidth />
    </View>
  );
  if (phase === 'submitting') return <Text style={styles.text}>{prepareSms ? 'Preparing SMS…' : 'Submitting SOS…'}</Text>;
  return (
    <View style={styles.stack}>
      {home && !!feedback && <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={prepareSms ? 'Hold for one second to prepare SMS' : 'Hold for one second to send SOS'}
        accessibilityHint={home ? 'Use the next button to continue without holding' : undefined}
        pressRetentionOffset={home ? 0 : undefined}
        onPressIn={startHold}
        onPressOut={() => {
          if (current.current !== 'holding') return;
          cancel();
          if (home) setFeedback(prepareSms ? 'Hold for one second to prepare the SMS.' : 'Hold for one second to send SOS.');
        }}
        style={[styles.hold, home && styles.homeHold]}
      >
        <Animated.View pointerEvents="none" style={[styles.fill, home && styles.homeFill, fill]} />
        {home && <HomeIcon name="warning" size={20} color="#fff" />}
        <Text style={home ? styles.homeLabel : styles.label}>{holdLabel}</Text>
      </Pressable>
      {home ? <Pressable accessibilityRole="button" style={styles.alternate}
        onPress={() => { if (current.current === 'idle') transition('confirm'); }}>
        <Text style={styles.alternateLabel}>{prepareSms ? 'Can’t hold? Prepare without holding' : 'Can’t hold? Send without holding'}</Text>
      </Pressable> : <Button label="Confirm without holding" variant="secondary" onPress={() => {
        if (current.current === 'idle') transition('confirm');
      }} fullWidth />}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  hold: {
    overflow: 'hidden', minHeight: 52, borderRadius: radius.full,
    backgroundColor: colors.beacon, justifyContent: 'center', alignItems: 'center',
  },
  homeHold: { height: 64, flexDirection: 'row', gap: 10, backgroundColor: authColors.red,
    shadowColor: authColors.red, shadowOffset: { width: 0, height: 12 }, shadowRadius: 12, shadowOpacity: 0.28, elevation: 4 },
  homeFill: { backgroundColor: '#AA2518' },
  homeLabel: { fontFamily: authFonts.bold, color: '#fff', fontSize: 16 },
  fill: { ...StyleSheet.absoluteFillObject, transformOrigin: 'left center', backgroundColor: colors.beaconPressed },
  label: { ...typography.label, color: colors.text },
  text: { ...typography.body, color: colors.text },
  feedback: { fontFamily: authFonts.semibold, color: '#6B4700', backgroundColor: '#FDF1D8',
    paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, overflow: 'hidden' },
  alternate: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#1111130F' },
  alternateLabel: { textAlign: 'center', fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  modalFrame: { flex: 1, backgroundColor: '#00000059', justifyContent: 'flex-end', alignItems: 'center', padding: 10 },
  dialog: { width: '100%', maxWidth: 520, backgroundColor: '#FFFFFF', borderRadius: 32, padding: 22, gap: 8 },
  dialogTitle: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  dialogBody: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted, marginBottom: 4 },
  primary: { minHeight: 56, borderRadius: 28, backgroundColor: authColors.ink, alignItems: 'center', justifyContent: 'center' },
  toast: { position: 'absolute', top: 108, left: 16, right: 16, minHeight: 60, padding: 12,
    borderRadius: 22, backgroundColor: authColors.ink, flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden' },
  toastLabel: { flex: 1, fontFamily: authFonts.semibold, fontSize: 14, color: '#FFFFFF' },
  undo: { backgroundColor: '#FFFFFF', minHeight: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center' },
  countdownBar: { height: 3, backgroundColor: authColors.red, position: 'absolute', bottom: 0, left: 0 },

});
