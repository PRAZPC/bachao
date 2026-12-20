import type { ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';
import { HomeGlass } from '../home/HomeGlass';

export type GuardianEnd = 'declined' | 'unavailable' | 'safe' | 'ended';

const outcome = {
  declined: ['Alert declined', 'Other guardians can still answer this alert.'],
  unavailable: ['Alert unavailable', 'You can no longer respond to this alert.'],
  safe: ['Reporter is safe', 'The reporter marked themselves safe while you were viewing.'],
  ended: ['Response ended', 'This alert is no longer assigned to you.'],
} as const;

export function GuardianResponseSheet({ title, children, map, onBack }: {
  title: string;
  children: ReactNode;
  map?: ReactNode;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { gesture, slide } = useSheetDismiss(onBack, reduced);
  return (
    <Modal visible statusBarTranslucent transparent animationType="none" onRequestClose={onBack}>
      <GestureHandlerRootView style={styles.screen}>
        {!!map && <View style={StyleSheet.absoluteFill}>{map}</View>}
        <Animated.View pointerEvents="box-none" style={[styles.anchor, { bottom: Math.max(14, insets.bottom + 8) }, slide]}
          entering={reduced ? undefined : sheetEnter}>
          <HomeGlass sheet style={styles.sheet}>
            <DismissGrip gesture={gesture} label="Dismiss Guardian response" onPress={onBack} />
            <View style={styles.header}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to Guardian alerts"
                onPress={onBack} style={styles.back}><HomeIcon name="back" /></Pressable>
              <View style={styles.heading}>
                <Text style={styles.copy}>Guardian</Text>
                <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              </View>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
              style={styles.content} contentContainerStyle={styles.stack}>
              {children}
            </ScrollView>
          </HomeGlass>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

export function GuardianResponseButton({ label, onPress, primary, disabled }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.button, primary && styles.primary, disabled && styles.dim]}>
      <Text style={[styles.label, primary && styles.white]}>{label}</Text>
    </Pressable>
  );
}

export function GuardianOutcome({ kind, onBack }: { kind: GuardianEnd; onBack: () => void }) {
  const [title, description] = outcome[kind];
  return (
    <GuardianResponseSheet title={title} onBack={onBack}>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>{description}</Text>
      <GuardianResponseButton label="Back to Alerts" primary onPress={onBack} />
    </GuardianResponseSheet>
  );
}

export function GuardianStages({ step }: { step: number }) {
  return (
    <View style={styles.stages}>
      {['Accepted', 'En route', 'Arrived', 'Closed'].map((label, index) => (
        <View key={label} style={styles.heading}>
          <View style={[styles.segment, index < step && styles.segmentDone, index === step && styles.segmentCurrent]} />
          <Text style={styles.step}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2' },
  anchor: { position: 'absolute', top: 80, left: 10, right: 10, alignItems: 'center', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '100%', padding: 14, paddingTop: 0, borderRadius: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFBF', alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 22 },
  copy: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14 },
  content: { flexGrow: 0, flexShrink: 1 },
  stack: { gap: 10 },
  stages: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  segment: { height: 8, borderRadius: 4, backgroundColor: '#11111317' },
  segmentDone: { backgroundColor: authColors.red },
  segmentCurrent: { backgroundColor: '#EF987F' },
  step: { fontFamily: authFonts.semibold, fontSize: 11, color: authColors.muted, marginTop: 6 },
  button: { minHeight: 54, borderRadius: 27, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1111130F' },
  primary: { backgroundColor: authColors.red },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 15 },
  white: { color: '#FFFFFF' },
  dim: { opacity: 0.55 },
});
