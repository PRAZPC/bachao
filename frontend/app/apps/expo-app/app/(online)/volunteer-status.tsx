// Volunteer application status: the stage, and the reason if staff rejected it.
import { ApplicationDocumentCorrection } from '../../components/profile/ApplicationDocumentCorrection';
import { useCallback } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RoleApplicationProgress, RoleApplicationStatusNotice, RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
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

  const correction = application?.document_request;
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(online)/account-details', params: { action: 'applications' } });
  }, [router]);

  return (
    <RoleStatusSheet title="Volunteer application" dim={from !== 'account'} onBack={goBack}>
      <RoleApplicationStatusNotice {...status.notice} />
      {correction && (application?.stage === 'submitted' || correction.pending) && (
        <ApplicationDocumentCorrection key={correction.id} request={correction}
          offline={status.notice.state === 'offline'} onChange={status.notice.onRetry} />
      )}
      {status.data && !application && (
        <Text style={[styles.body, styles.loader]}>You have not applied to be a volunteer.</Text>
      )}
      {application && (
        <>
          <RoleStatusCard>
            <View style={styles.stack}>
              <RoleStatusLabel
                label={correction?.pending ? 'Action needed' : application.stage.replace(/_/g, ' ')}
                tone={correction?.pending || application.stage === 'rejected' ? 'warn' : application.stage === 'approved' ? 'ok' : 'info'}
              />
              <Text accessibilityRole="header" style={styles.title}>
                {application.specialization || 'Volunteer application'}
              </Text>
              {!correction?.pending && <Text style={styles.body}>{stageMessage(application.stage)}</Text>}
              {canReapply && (
                <RoleStatusAction
                  label={RoleApplicationDraft.has('volunteer-kyc') ? 'Continue new application' : 'Apply again'}
                  disabled={!!status.notice.state || status.notice.fetching}
                  onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc', params: { from: 'status' } })}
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

          <RoleApplicationProgress steps={steps} />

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
