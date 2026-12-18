// Volunteer application status: the stage, and the reason if staff rejected it.
import { useCallback } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RoleApplicationStatusNotice, RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
import { VolunteersService } from '../services/api/volunteer.service';
import { formatDateTime } from '../services/organizationStatus';
import { stageMessage, stageSteps } from '../services/volunteerStatus';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';
import { volunteerProfileKey, useRoleApplicationStatus } from '../../components/profile/useRoleApplicationStatus';

export default function VolunteerStatusScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const status = useRoleApplicationStatus(volunteerProfileKey, VolunteersService.getMine);
  const application = status.data?.volunteer;
  const steps = application ? stageSteps(application.stage) : [];
  const canReapply = application?.stage === 'rejected';

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [router]);

  return (
    <RoleStatusSheet title="Volunteer application" dim={from !== 'account'} onBack={goBack}>
      <RoleApplicationStatusNotice {...status.notice} />
      {status.data && !application && (
        <Text style={[styles.body, styles.loader]}>You have not applied to be a volunteer.</Text>
      )}
      {application && (
        <>
          <RoleStatusCard>
            <View style={styles.stack}>
              <RoleStatusLabel
                label={application.stage.replace(/_/g, ' ')}
                tone={application.rejection_reason ? 'warn' : 'info'}
              />
              <Text accessibilityRole="header" style={styles.title}>
                {application.specialization || 'Volunteer application'}
              </Text>
              <Text style={styles.body}>{stageMessage(application.stage)}</Text>
              {canReapply && (
                <RoleStatusAction
                  label={RoleApplicationDraft.has('volunteer-kyc') ? 'Continue new application' : 'Apply again'}
                  disabled={!!status.notice.state || status.notice.fetching}
                  onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc', params: { from: 'profile' } })}
                />
              )}
            </View>
          </RoleStatusCard>

          {!!application.rejection_reason && (
            <RoleStatusCard>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={styles.title}>Reason for rejection</Text>
                <Text style={styles.body}>{application.rejection_reason}</Text>
              </View>
            </RoleStatusCard>
          )}

          {steps.length > 0 && (
            <RoleStatusCard>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={styles.title}>Application progress</Text>
                {steps.map((step) => (
                  <View key={step.key} style={styles.progressRow}>
                    <Text style={styles.stepLabel}>{step.label}</Text>
                    <RoleStatusLabel label={step.reached ? 'Reached' : 'Pending'} tone={step.reached ? 'ok' : 'neutral'} />
                  </View>
                ))}
              </View>
            </RoleStatusCard>
          )}

          <RoleStatusCard>
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.title}>Application details</Text>
              <Text selectable style={styles.body}>License {application.license_number || 'not provided'}</Text>
              {!!formatDateTime(application.created_at) && (
                <Text style={styles.body}>Applied on {formatDateTime(application.created_at).slice(0, 10)}</Text>
              )}
            </View>
          </RoleStatusCard>
        </>
      )}
    </RoleStatusSheet>
  );
}
