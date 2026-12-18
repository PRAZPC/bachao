// Organization application status: the stage, and what staff have recorded so far.
import { useCallback } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RoleApplicationStatusNotice, RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
import { OrganizationsService } from '../services/api/organization.service';
import { formatDateTime, stageMessage, stageSteps } from '../services/organizationStatus';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';
import { organizationProfileKey, useRoleApplicationStatus } from '../../components/profile/useRoleApplicationStatus';

export default function OrganizationStatusScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const status = useRoleApplicationStatus(organizationProfileKey, OrganizationsService.getMine);
  const org = status.data?.organization;
  const steps = org ? stageSteps(org.stage) : [];
  const canReapply = org?.stage === 'rejected' && org.is_owner;

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [router]);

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
    <RoleStatusSheet title="Organization application" dim={from !== 'account'} onBack={goBack}>
      <RoleApplicationStatusNotice {...status.notice} />
      {status.data && !org && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {org && (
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
              {canReapply && (
                <RoleStatusAction
                  label={RoleApplicationDraft.has('organization') ? 'Continue new application' : 'Apply again'}
                  disabled={!!status.notice.state || status.notice.fetching}
                  onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/organization', params: { from: 'profile' } })}
                />
              )}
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
          {steps.length > 0 && (
            <RoleStatusCard>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={styles.title}>Application progress</Text>
                {steps.map((step) => (
                  <Text key={step.key} style={styles.body}>
                    {step.label} · {step.reached ? 'Reached' : 'Pending'}
                  </Text>
                ))}
              </View>
            </RoleStatusCard>
          )}
          {detail('Needs', org.needs)}
          {detail('Agreed terms', org.agreed_terms)}
        </>
      )}
    </RoleStatusSheet>
  );
}
