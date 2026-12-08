import React, { useCallback, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button } from './ui';
import { colors, radius, spacing, typography } from '../app/config/theme';

type Phase = 'idle' | 'holding' | 'confirm' | 'queued' | 'submitting';

function foreground() {
  if (Platform.OS === 'web') {
    return typeof document !== 'undefined' && document.visibilityState !== 'hidden';
  }
  return AppState.currentState === 'active';
}

export default function SosSendControl({ onSend }: { onSend: () => Promise<void> }) {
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
      <Text style={styles.text}>Send this SOS? You’ll have five seconds to cancel.</Text>
      <Button label="Confirm SOS" onPress={queue} fullWidth />
      <Button label="Keep reviewing" variant="ghost" onPress={cancel} fullWidth />
    </View>
  );
  if (phase === 'submitting') return <Text style={styles.text}>Submitting SOS…</Text>;
  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hold for one second to send SOS"
        onPressIn={startHold}
        onPressOut={() => { if (current.current === 'holding') cancel(); }}
        style={styles.hold}
      >
        <View pointerEvents="none" style={[styles.fill, { width: `${phase === 'holding' ? progress * 100 : 0}%` }]} />
        <Text style={styles.label}>Hold to send SOS</Text>
      </Pressable>
      <Button label="Confirm without holding" variant="secondary" onPress={() => {
        if (current.current === 'idle') transition('confirm');
      }} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  hold: {
    overflow: 'hidden', minHeight: 52, borderRadius: radius.full,
    backgroundColor: colors.beacon, justifyContent: 'center', alignItems: 'center',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.beaconPressed },
  label: { ...typography.label, color: colors.text },
  text: { ...typography.body, color: colors.text },
});
