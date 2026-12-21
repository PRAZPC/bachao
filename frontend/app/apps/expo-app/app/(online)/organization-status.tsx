// Organization application status: the stage, and what staff have recorded so far.
import { ApplicationDocumentCorrection } from '../../components/profile/ApplicationDocumentCorrection';
import { useCallback } from 'react';
import { View, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RoleApplicationProgress, RoleApplicationStatusNotice, RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
import { OrganizationsService } from '../services/api/organization.service';
import { formatDateTime, stageMessage, stageSteps } from '../services/organizationStatus';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';
import { organizationAlertAccessKey, organizationProfileKey, useRoleApplicationStatus } from '../../components/profile/useRoleApplicationStatus';

export default function OrganizationStatusScreen() {
  const router = useRouter();
  const { from, organization } = useLocalSearchParams<{ from?: string; organization?: string }>();
  const status = useRoleApplicationStatus(organizationProfileKey, () => OrganizationsService.getMine(organization),
    { scope: organization });
  const org = status.data?.organization;
  const steps = org ? stageSteps(org.stage) : [];
  const canReapply = org?.stage === 'rejected' && org.is_owner;

  const correction = org?.document_request;
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(online)/account-details', params: { action: 'applications' } });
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
  const alertAccess = useRoleApplicationStatus(organizationAlertAccessKey, () => OrganizationsService.getAbilities(org?.id),
    { enabled: approved, poll: false, scope: org ? String(org.id) : undefined });
  const canOpenAlerts = approved && alertAccess.data?.can_receive_alerts === true &&
    alertAccess.data.organization?.id === org.id;

  return (
    <RoleStatusSheet title="Organization application" dim={from !== 'account'} onBack={goBack}>
      <RoleApplicationStatusNotice {...status.notice} />
      {correction && (org?.stage === 'submitted' || correction.pending) && (
        <ApplicationDocumentCorrection key={correction.id} request={correction}
          offline={status.notice.state === 'offline'} onChange={status.notice.onRetry} />
      )}
      {status.data && !org && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {org && (
        <>
          <RoleStatusCard>
            <View style={styles.stack}>
              <RoleStatusLabel
                label={correction?.pending ? 'Action needed' : approved ? 'Approved' : org.stage.replace(/_/g, ' ')}
                tone={correction?.pending ? 'warn' : approved ? 'ok' : org.stage === 'rejected' ? 'danger' : 'info'}
              />
              <Text accessibilityRole="header" style={styles.title}>{org.name}</Text>
              <Text style={styles.body}>{org.organization_type}</Text>
              {!!formatDateTime(org.created_at) && (
                <Text style={styles.body}>Applied on {formatDateTime(org.created_at).slice(0, 10)}</Text>
              )}
              {!correction?.pending && <Text style={styles.body}>{stageMessage(org.stage)}</Text>}
              {canReapply && (
                <RoleStatusAction
                  label={RoleApplicationDraft.has('organization') ? 'Continue new application' : 'Apply again'}
                  disabled={!!status.notice.state || status.notice.fetching}
                  onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/organization', params: { from: 'status' } })}
                />
              )}
              {canOpenAlerts && (
                <RoleStatusAction label="Open Organization alerts" disabled={!!alertAccess.notice.state}
                  onPress={() => router.push({ pathname: '/(online)/organization-alerts', params: { organization: String(org.id) } })} />
              )}
              {approved && org.can_manage_members === true && (
                <RoleStatusAction
                  label="Manage members"
                  onPress={() => router.push({ pathname: '/(online)/organization-members', params: { from: 'status', organization: String(org.id) } })}
                />
              )}
            </View>
          </RoleStatusCard>

          {detail('Reason for rejection', org.rejection_reason)}
          {['meeting_scheduled', 'terms_agreed', 'approved'].includes(org.stage) &&
            detail('Meeting', [formatDateTime(org.meeting_at), org.meeting_details].filter(Boolean).join('\n'))}
          <RoleApplicationProgress steps={steps} />
          {['terms_agreed', 'approved'].includes(org.stage) && <>
            {detail('Needs', org.needs)}
            {detail('Agreed terms', org.agreed_terms)}
          </>}
        </>
      )}
    </RoleStatusSheet>
  );
}
