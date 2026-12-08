// Organization application status: the stage, and what staff have recorded so far.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, ActivityIndicator, StatusBar } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppBar, Button, Card, StatusChip } from '../../components/ui';
import { colors, spacing, typography } from '../config/theme';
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

  const detail = (title: string, text?: string) => text ? (
    <Card>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.body}>{text}</Text>
      </View>
    </Card>
  ) : null;

  const approved = org?.stage === 'approved';

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Application status" onBack={goBack} />
      {gate === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.loader} />}
      {gate === 'none' && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your organization.</Text>
          <Button label="Try again" onPress={retry} fullWidth />
        </View>
      )}

      {gate === 'ready' && org && (
        <ScrollView contentContainerStyle={styles.content}>
          <Card>
            <View style={styles.stack}>
              <StatusChip
                label={approved ? 'Approved' : org.stage.replace(/_/g, ' ')}
                tone={approved ? 'ok' : org.stage === 'rejected' ? 'danger' : 'info'}
              />
              <Text accessibilityRole="header" style={styles.title}>{org.name}</Text>
              <Text style={styles.body}>{org.organization_type}</Text>
              {!!formatDateTime(org.created_at) && (
                <Text style={styles.body}>Applied on {formatDateTime(org.created_at).slice(0, 10)}</Text>
              )}
              <Text style={styles.body}>{stageMessage(org.stage)}</Text>
              {approved && org.can_manage_members === true && (
                <Button
                  label="Manage members"
                  onPress={() => router.push('/(online)/organization-members' as any)}
                  fullWidth
                />
              )}
            </View>
          </Card>

          {detail('Reason for rejection', org.rejection_reason)}
          {detail('Meeting', [formatDateTime(org.meeting_at), org.meeting_details].filter(Boolean).join('\n'))}
          <Card>
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.title}>Application progress</Text>
              {stageSteps(org.stage).map((step) => (
                <Text key={step.key} style={styles.body}>
                  {step.label} · {step.reached ? 'Reached' : 'Pending'}
                </Text>
              ))}
            </View>
          </Card>
          {detail('Needs', org.needs)}
          {detail('Agreed terms', org.agreed_terms)}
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
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
});
