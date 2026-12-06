// Volunteer application status: the stage, and the reason if staff rejected it.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { VolunteersService } from '../services/api/volunteer.service';
import type { MyVolunteerApplication } from '../services/api/volunteer.service';
import { formatDateTime } from '../services/organizationStatus';
import { stageMessage, stageSteps } from '../services/volunteerStatus';

type Gate = 'loading' | 'none' | 'ready' | 'error';

export default function VolunteerStatusScreen() {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('loading');
  const [application, setApplication] = useState<MyVolunteerApplication | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const out = await VolunteersService.getMine();
      if (seq !== loadSeq.current) return;
      setApplication(out.volunteer);
      setGate(out.volunteer ? 'ready' : 'none');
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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Volunteer status</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={Colors.primary} style={styles.loader} />}

      {gate === 'none' && <Text style={[styles.plain, styles.pad]}>You have not applied to be a volunteer.</Text>}

      {gate === 'error' && (
        <View style={styles.pad}>
          <Text style={styles.plain}>Could not load your application.</Text>
          <TouchableOpacity onPress={retry} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {gate === 'ready' && application && (
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{application.specialization}</Text>
            <Text style={styles.muted}>License {application.license_number}</Text>
            {!!formatDateTime(application.created_at) && (
              <Text style={styles.muted}>Applied on {formatDateTime(application.created_at).slice(0, 10)}</Text>
            )}
          </View>

          <Text style={styles.message}>{stageMessage(application.stage)}</Text>

          {stageSteps(application.stage).map((s) => (
            <View key={s.key} style={styles.step}>
              <MaterialIcons
                name={s.reached ? 'check-circle' : 'radio-button-unchecked'}
                size={22}
                color={s.reached ? Colors.success : Colors.neutral[400]}
              />
              <Text style={s.reached ? styles.plain : styles.muted}>{s.label}</Text>
            </View>
          ))}

          {!!application.rejection_reason && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Reason for rejection</Text>
              <Text style={styles.plain}>{application.rejection_reason}</Text>
            </View>
          )}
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
