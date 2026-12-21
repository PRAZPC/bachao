import { ApplicationDocumentCorrection } from '../../components/profile/ApplicationDocumentCorrection';
import { useCallback } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  RoleApplicationProgress, RoleApplicationStatusNotice, RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet,
  roleStatusText as styles,
} from '../../components/profile/RoleStatusSheet';
import { guardianProfileKey, useRoleApplicationStatus } from '../../components/profile/useRoleApplicationStatus';
import { GuardiansService } from '../services/api/guardians.service';
import { formatDateTime } from '../services/organizationStatus';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';

export default function GuardianStatusScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const status = useRoleApplicationStatus(guardianProfileKey, GuardiansService.findMyProfile);
  const application = status.data;
  const applied = formatDateTime(application?.created_at).slice(0, 10);
  const approved = application?.is_approved === true;
  const rejected = application?.application_status === 'rejected';
  const correction = application?.document_request;
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(online)/account-details', params: { action: 'applications' } });
  }, [router]);

  return (
    <RoleStatusSheet title="Guardian application" dim={from !== 'account'} onBack={goBack}>
      <RoleApplicationStatusNotice {...status.notice} />
      {correction && !approved && !rejected && (
        <ApplicationDocumentCorrection key={correction.id} request={correction}
          offline={status.notice.state === 'offline'} onChange={status.notice.onRetry} />
      )}
      {application === null && !status.notice.state && (
        <RoleStatusCard>
          <Text style={styles.body}>This account has no Guardian application.</Text>
        </RoleStatusCard>
      )}
      {application && (
        <>
          <RoleStatusCard>
            <View style={styles.stack}>
              <RoleStatusLabel label={correction?.pending ? 'Action needed' : approved ? 'Approved' : rejected ? 'Not approved' : 'Pending approval'} tone={approved ? 'ok' : rejected ? 'danger' : 'warn'} />
              <Text accessibilityRole="header" style={styles.title}>{application.certificate_type || 'Guardian certificate'}</Text>
              {!!applied && <Text style={styles.body}>Applied on {applied}</Text>}
              {!correction?.pending && !rejected && <Text style={styles.body}>
                {approved ? 'You can now review Guardian alerts and set your availability.' :
                  'Bachao staff will review your certificate. Check here for the decision.'}
              </Text>}
              {rejected && <>
                <Text accessibilityRole="header" style={styles.title}>Reason for rejection</Text>
                <Text style={styles.body}>{application.rejection_reason}</Text>
                <RoleStatusAction label={RoleApplicationDraft.has('guardian') ? 'Continue new application' : 'Apply again'}
                  disabled={!!status.notice.state || status.notice.fetching}
                  onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/guardian', params: { from: 'status' } })} />
              </>}
              {approved && <RoleStatusAction label="Open Guardian alerts" disabled={status.notice.state === 'offline'}
                onPress={() => router.push('/(online)/guardian-incidents')} />}
            </View>
          </RoleStatusCard>
          {!rejected && <RoleApplicationProgress steps={[
            { key: 'submitted', label: 'Application submitted', reached: true },
            { key: 'approved', label: 'Approved', reached: approved },
          ]} />}
        </>
      )}
    </RoleStatusSheet>
  );
}
