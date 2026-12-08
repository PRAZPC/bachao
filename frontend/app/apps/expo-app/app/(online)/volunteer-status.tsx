// Volunteer application status: the stage, and the reason if staff rejected it.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, StatusBar } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppBar, Button, Card, StatusChip } from '../../components/ui';
import { colors, spacing, typography } from '../config/theme';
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
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Volunteer application" onBack={goBack} />

      {gate === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.loader} />}
      {gate === 'none' && (
        <Text style={[styles.body, styles.loader]}>You have not applied to be a volunteer.</Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your application.</Text>
          <Button label="Try again" onPress={retry} fullWidth />
        </View>
      )}

      {gate === 'ready' && application && (
        <ScrollView contentContainerStyle={styles.content}>
          <Card>
            <View style={styles.stack}>
              <StatusChip
                label={application.stage.replace(/_/g, ' ')}
                tone={application.rejection_reason ? 'warn' : 'info'}
              />
              <Text accessibilityRole="header" style={styles.title}>
                {application.specialization || 'Volunteer application'}
              </Text>
              <Text style={styles.body}>{stageMessage(application.stage)}</Text>
            </View>
          </Card>

          {!!application.rejection_reason && (
            <Card>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={styles.title}>Reason for rejection</Text>
                <Text style={styles.body}>{application.rejection_reason}</Text>
              </View>
            </Card>
          )}

          <Card>
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.title}>Application progress</Text>
              {stageSteps(application.stage).map((step) => (
                <View key={step.key} style={styles.progressRow}>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                  <StatusChip label={step.reached ? 'Reached' : 'Pending'} tone={step.reached ? 'ok' : 'neutral'} />
                </View>
              ))}
            </View>
          </Card>

          <Card>
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.title}>Application details</Text>
              <Text selectable style={styles.body}>License {application.license_number || 'not provided'}</Text>
              {!!formatDateTime(application.created_at) && (
                <Text style={styles.body}>Applied on {formatDateTime(application.created_at).slice(0, 10)}</Text>
              )}
            </View>
          </Card>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loader: { margin: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  stack: { gap: spacing.sm },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
  stepLabel: { ...typography.body, color: colors.text, flex: 1 },
});
