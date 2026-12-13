import React, { useCallback, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button } from './ui';
import { HomeIcon } from './home/HomeIcon';
import { authColors, authFonts } from '../app/config/authTheme';
import { colors, radius, spacing, typography } from '../app/config/theme';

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
  const [progress, setProgress] = useState(0);
  const [seconds, setSeconds] = useState(5);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);

  const transition = useCallback((next: Phase) => {
    generation.current += 1;
    if (timer.current !== null) clearInterval(timer.current);
    timer.current = null;
    current.current = next;
    setPhase(next);
  }, []);

  const cancel = useCallback(() => transition('idle'), [transition]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') cancel();
    });
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const visibilityChanged = () => { if (!foreground()) cancel(); };
    if (web) document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      focused.current = false;
      sub.remove();
      if (web) document.removeEventListener('visibilitychange', visibilityChanged);
      cancel();
    };
  }, [cancel]));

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
    transition('holding');
    setProgress(0);
    const ticket = generation.current;
    const start = Date.now();
    timer.current = setInterval(() => {
      if (ticket !== generation.current) return;
      if (!focused.current || !foreground()) return cancel();
      const fraction = Math.min(1, (Date.now() - start) / 1000);
      setProgress(fraction);
      if (fraction >= 1) queue();
    }, 25);
  }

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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={prepareSms ? 'Hold for one second to prepare SMS' : 'Hold for one second to send SOS'}
        accessibilityHint={home ? 'Tap for a confirmation button' : undefined}
        onPressIn={startHold}
        onPressOut={() => { if (current.current === 'holding') cancel(); }}
        onPress={home ? () => { if (current.current === 'idle') transition('confirm'); } : undefined}
        style={[styles.hold, home && styles.homeHold]}
      >
        <View pointerEvents="none" style={[styles.fill, home && styles.homeFill, { width: `${phase === 'holding' ? progress * 100 : 0}%` }]} />
        {home && <HomeIcon name="warning" size={20} color="#fff" />}
        <Text style={home ? styles.homeLabel : styles.label}>{holdLabel}</Text>
      </Pressable>
      {!home && <Button label="Confirm without holding" variant="secondary" onPress={() => {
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
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.beaconPressed },
  label: { ...typography.label, color: colors.text },
  text: { ...typography.body, color: colors.text },
});
