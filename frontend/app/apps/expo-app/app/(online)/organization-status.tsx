// Organization application status: the stage, and what staff have recorded so far.
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
import { authColors } from '../config/authTheme';
import { OrganizationsService } from '../services/api/organization.service';
import type { MyOrganization } from '../services/api/organization.service';
import { formatDateTime, stageMessage, stageSteps } from '../services/organizationStatus';

type Gate = 'loading' | 'none' | 'ready' | 'error';

export default function OrganizationStatusScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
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

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [router]);

  const retry = () => {
    setGate('loading');
    void load();
  };

  const detail = (title: string, text?: string) => text ? (
    <RoleStatusCard>
      <View style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.body}>{text}</Text>
      </View>
    </RoleStatusCard>
  ) : null;

  const approved = org?.stage === 'approved';

  return (
    <RoleStatusSheet title="Organization application" dim={from !== "account"} onBack={goBack}>
      {gate === 'loading' && <ActivityIndicator size="large" color={authColors.red} style={styles.loader} />}
      {gate === 'none' && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {gate === 'error' && (
        <RoleStatusCard>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your organization.</Text>
          <RoleStatusAction label="Try again" onPress={retry} />
        </RoleStatusCard>
      )}

      {gate === 'ready' && org && (
        <>
          <RoleStatusCard>
            <View style={styles.stack}>
              <RoleStatusLabel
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
                <RoleStatusAction
                  label="Manage members"
                  onPress={() => router.push({ pathname: '/(online)/organization-members', params: { from: 'status' } })}
                />
              )}
            </View>
          </RoleStatusCard>

          {detail('Reason for rejection', org.rejection_reason)}
          {detail('Meeting', [formatDateTime(org.meeting_at), org.meeting_details].filter(Boolean).join('\n'))}
          <RoleStatusCard>
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.title}>Application progress</Text>
              {stageSteps(org.stage).map((step) => (
                <Text key={step.key} style={styles.body}>
                  {step.label} · {step.reached ? 'Reached' : 'Pending'}
                </Text>
              ))}
            </View>
          </RoleStatusCard>
          {detail('Needs', org.needs)}
          {detail('Agreed terms', org.agreed_terms)}
        </>
      )}
    </RoleStatusSheet>
  );
}
