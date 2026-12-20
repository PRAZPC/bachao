import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_CONFIG } from '../../app/config/api.config';
import { authColors, authFonts } from '../../app/config/authTheme';
import { ApiClient } from '../../app/services/api/client';
import { GuardiansService } from '../../app/services/api/guardians.service';
import { guardianAlertPreviewKey } from '../../app/services/guardianIncidents';
import { connectGuardianAlerts, type IncomingGuardianAlert } from '../../app/services/guardianSocket';

const noticeDuration = 30_000;

export function GuardianAlertBanner({ active }: { active: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const [alert, setAlert] = useState<IncomingGuardianAlert | null>(null);
  const seen = useRef(new Set<number>());

  useEffect(() => {
    if (!active) {
      setAlert(null);
      return;
    }
    let stop: (() => void) | undefined;
    let generation = 0;
    const reconcile = async (state: string) => {
      const current = ++generation;
      stop?.();
      stop = undefined;
      if (state !== 'active') {
        setAlert(null);
        return;
      }
      const profile = await GuardiansService.getMyProfile().catch(() => null);
      if (generation !== current || !profile?.is_approved) return;
      stop = connectGuardianAlerts({
        url: `${API_CONFIG.WS_URL}/ws/guardians`,
        getToken: () => ApiClient.getToken(),
        onEvent: () => { void queryClient.invalidateQueries({ queryKey: guardianAlertPreviewKey }); },
        onIncoming: (incoming) => {
          if (seen.current.has(incoming.incidentId)) return;
          if (seen.current.size >= 64) {
            const oldest = seen.current.values().next().value;
            if (oldest !== undefined) seen.current.delete(oldest);
          }
          seen.current.add(incoming.incidentId);
          setAlert(incoming);
        },
      });
    };
    void reconcile(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', state => void reconcile(state));
    return () => {
      generation += 1;
      subscription.remove();
      stop?.();
    };
  }, [active, queryClient]);

  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => setAlert(null), noticeDuration);
    return () => clearTimeout(timer);
  }, [alert]);

  if (!active || !alert) return null;
  const review = () => {
    setAlert(null);
    router.push({ pathname: '/(online)/guardian-incidents', params: { incident: String(alert.incidentId) } });
  };

  return (
    <View pointerEvents="box-none" style={[styles.overlay, { top: insets.top + 8 }]}>
      <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityLabel="Review new Guardian alert"
          onPress={review} style={styles.open}>
          <Feather name="bell" size={20} color={authColors.red} />
          <View style={styles.copy} accessibilityLiveRegion="polite">
            <Text style={styles.title}>New Guardian alert</Text>
            <Text style={styles.subtitle}>Tap to review the incident</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss Guardian alert"
          onPress={() => setAlert(null)} style={styles.dismiss}>
          <Feather name="x" size={19} color={authColors.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 16, right: 16, zIndex: 100, elevation: 12 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: authColors.paper, borderRadius: 22,
    borderColor: authColors.line, borderWidth: StyleSheet.hairlineWidth, padding: 6,
    shadowColor: authColors.ink, shadowOffset: { width: 0, height: 4 }, shadowRadius: 14, shadowOpacity: 0.16,
    elevation: 6,
  },
  open: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingLeft: 12, gap: 12 },
  copy: { flex: 1, paddingVertical: 4 },
  title: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 15 },
  subtitle: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 13 },
  dismiss: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
