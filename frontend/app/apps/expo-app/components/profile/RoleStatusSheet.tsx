import { SheetBackdrop } from '../SheetMotion';
import { useCallback, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';
import { TrackingDrawer } from '../reporting/ReportSheet';

const ignoreHeight = () => {};

export function RoleStatusSheet({ title, onBack, children, gripName = 'application status', dim = true }: { title: string; onBack: () => void; children: ReactNode; gripName?: string; dim?: boolean }) {
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]));

  return (
    <View style={[styles.screen, dim && styles.scrim]} pointerEvents={focused ? 'auto' : 'none'}
      accessibilityViewIsModal={focused} accessibilityElementsHidden={!focused}
      importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}>
      {focused && <StatusBar style="dark" />}
      <SheetBackdrop onPress={onBack} />
      <View style={[styles.bounds, { top: insets.top }]} pointerEvents="box-none">
        <TrackingDrawer bottom={Math.max(12, insets.bottom)} reduced={reduced} onHeightChange={ignoreHeight}
          gripName={gripName} animateEntrance>
          <View style={styles.content}>
            <View style={styles.header}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back}>
                <HomeIcon name="back" />
              </Pressable>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            </View>
            {children}
          </View>
        </TrackingDrawer>
      </View>
    </View>
  );
}

export function RoleStatusCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function RoleApplicationProgress({ steps }: { steps: readonly { key: string; label: string; reached: boolean }[] }) {
  if (!steps.length) return null;
  return (
    <RoleStatusCard>
      <Text accessibilityRole="header" style={roleStatusText.title}>Application progress</Text>
      {steps.map(step => (
        <View key={step.key} style={roleStatusText.progressRow}>
          <Text style={roleStatusText.stepLabel}>{step.label}</Text>
          <RoleStatusLabel label={step.reached ? 'Reached' : 'Pending'} tone={step.reached ? 'ok' : 'neutral'} />
        </View>
      ))}
    </RoleStatusCard>
  );
}

export function RoleApplicationStatusNotice({ state, hasData, fetching, onRetry }: {
  state: 'offline' | 'error' | 'loading' | null;
  hasData: boolean;
  fetching: boolean;
  onRetry: () => void;
}) {
  if (!state) return null;
  if (state === 'loading') {
    return <ActivityIndicator accessibilityLabel="Loading application status" size="large"
      color={authColors.red} style={roleStatusText.loader} />;
  }

  const offline = state === 'offline';
  const message = offline
    ? hasData ? 'You’re offline. Showing the last status.' : 'Reconnect to check your application.'
    : hasData ? 'Could not refresh your application. Showing the last status.' : 'Could not load your application.';
  return (
    <RoleStatusCard>
      <Text accessibilityLiveRegion="polite" style={roleStatusText.body}>{message}</Text>
      {!offline && <RoleStatusAction label={fetching ? 'Checking…' : 'Try again'} disabled={fetching} onPress={onRetry} />}
    </RoleStatusCard>
  );
}

export function RoleStatusAction({ label, onPress, disabled, variant }: {
  label: string; onPress: () => void; disabled?: boolean; variant?: 'danger' | 'ghost' | 'secondary';
}) {
  const secondary = variant === 'ghost' || variant === 'secondary';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[styles.action, secondary && styles.secondary, variant === 'danger' && styles.danger,
        disabled && styles.disabled]}>
      <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export function RoleStatusLabel({ label, tone }: { label: string; tone?: 'ok' | 'warn' | 'info' | 'danger' | 'neutral' }) {
  return <Text style={[styles.badge, tone === 'ok' && styles.green,
    (tone === 'warn' || tone === 'danger') && styles.amber]}>{label}</Text>;
}

export const roleStatusText = StyleSheet.create({
  loader: { margin: 18 },
  stack: { gap: 8 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontFamily: authFonts.heading, fontSize: 18, color: authColors.ink },
  body: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted },
  stepLabel: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.ink, flex: 1, includeFontPadding: false },
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrim: { backgroundColor: '#11111326' },
  bounds: { ...StyleSheet.absoluteFill },
  content: { gap: 10, paddingBottom: 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: authColors.white, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink, includeFontPadding: false },
  card: { borderWidth: 1, borderColor: authColors.line, borderRadius: 22, backgroundColor: '#FFFFFFC9', padding: 14, gap: 10 },
  action: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24, backgroundColor: authColors.ink,
    alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: authColors.soft },
  secondaryLabel: { color: authColors.ink },
  danger: { backgroundColor: authColors.red },
  disabled: { opacity: 0.55 },
  actionLabel: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.white, textAlign: 'center', includeFontPadding: false },
  badge: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 5,
    backgroundColor: authColors.soft, fontFamily: authFonts.semibold, fontSize: 12, color: authColors.ink, includeFontPadding: false },
  green: { backgroundColor: '#E4F5F1', color: '#0A6B5E' },
  amber: { backgroundColor: '#FDF1D8', color: '#8A5A00' },
});
