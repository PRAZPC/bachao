// Organization application status: the stage, and what staff have recorded so far.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { OrganizationsService } from '../services/api/organization.service';
import type { MyOrganization } from '../services/api/organization.service';
import { formatDateTime, stageMessage, stageSteps } from '../services/organizationStatus';

type Gate = 'loading' | 'none' | 'ready' | 'error';

export default function OrganizationStatusScreen() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('loading');
  const [org, setOrg] = useState<MyOrganization | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const out = await OrganizationsService.getMine();
      if (seq !== loadSeq.current) return;
      setOrg(out.organization);
      setGate(out.organization ? 'ready' : 'none');
    } catch {
      if (seq !== loadSeq.current) return;
      // A failed background refresh keeps what is already on screen.
      setGate((g) => (g === 'loading' ? 'error' : g));
    }
  }, []);

  // Load when the screen opens, then about every 10 s while it stays open.
  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => void load(), 10000);
      return () => clearInterval(timer);
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
  };

  const retry = () => {
    setGate('loading');
    void load();
  };

  const detail = (title: string, text?: string) =>
    text ? (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.plain}>{text}</Text>
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Application status</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={Colors.primary} style={styles.loader} />}

      {gate === 'none' && <Text style={[styles.plain, styles.pad]}>This account does not belong to an organization.</Text>}

      {gate === 'error' && (
        <View style={styles.pad}>
          <Text style={styles.plain}>Could not load your organization.</Text>
          <TouchableOpacity onPress={retry} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {gate === 'ready' && org && (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{org.name}</Text>
            <Text style={styles.muted}>{org.organization_type}</Text>
            {!!formatDateTime(org.created_at) && (
              <Text style={styles.muted}>Applied on {formatDateTime(org.created_at).slice(0, 10)}</Text>
            )}
          </View>

          <Text style={styles.message}>{stageMessage(org.stage)}</Text>

          {stageSteps(org.stage).map((s) => (
            <View key={s.key} style={styles.step}>
              <MaterialIcons
                name={s.reached ? 'check-circle' : 'radio-button-unchecked'}
                size={22}
                color={s.reached ? Colors.success : Colors.neutral[400]}
              />
              <Text style={s.reached ? styles.plain : styles.muted}>{s.label}</Text>
            </View>
          ))}

          {detail('Reason for rejection', org.rejection_reason)}
          {detail(
            'Meeting',
            [formatDateTime(org.meeting_at), org.meeting_details].filter(Boolean).join('\n'),
          )}
          {detail('Needs', org.needs)}
          {detail('Agreed terms', org.agreed_terms)}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  backButton: { padding: 4 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary },
  loader: { marginTop: 40 },
  pad: { padding: 16, gap: 12 },
  card: { backgroundColor: Colors.white, borderRadius: 12, padding: 14, gap: 4 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: Colors.textPrimary },
  message: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  plain: { fontSize: 14, color: Colors.textPrimary },
  muted: { fontSize: 14, color: Colors.textTertiary },
  button: { alignSelf: 'flex-start', backgroundColor: Colors.primary, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
  buttonText: { color: Colors.white, fontWeight: '600' },
});
