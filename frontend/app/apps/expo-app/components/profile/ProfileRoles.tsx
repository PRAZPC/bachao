import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { BadgeCheck, Clock3, Plus } from 'lucide-react-native';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { MyOrganization } from '../../app/services/api/organization.service';
import { VolunteersService } from '../../app/services/api/volunteer.service';
import type { GuardianProfile, UserProfile } from '../../app/services/api/types';
import { formatRole } from '../../app/services/profile-display';
import { HomeIcon } from '../home/HomeIcon';
import { GlassSurface } from '../ui/GlassSurface';
import { volunteerProfileKey } from './useRoleApplicationStatus';

const guardianArt = require('../../assets/images/home/badge-first-responder.webp');
const volunteerArt = require('../../assets/images/home/badge-neighbour.webp');

export function ProfileRoles({ active, offline, session, user, guardianQuery, organizationQuery, photo, onOpenAccount, onOpenGuardian, onOpenOrganization }: {
  active: boolean; offline: boolean; session: number; user: UserProfile; guardianQuery: UseQueryResult<GuardianProfile | null>;
  organizationQuery: UseQueryResult<{ organization: MyOrganization | null }>;
  photo?: ImageSourcePropType; onOpenAccount: () => void; onOpenGuardian?: () => void; onOpenOrganization: () => void;
}) {
  const router = useRouter();
  const enabled = active && !offline && !!user.is_verified;
  const volunteerQuery = useQuery({
    queryKey: [...volunteerProfileKey, session],
    queryFn: () => VolunteersService.getMine(),
    enabled,
    retry: false,
  });
  const guardian = guardianQuery.data;
  const volunteer = volunteerQuery.data?.volunteer;
  const organization = organizationQuery.data?.organization;
  const loadError = enabled && (guardianQuery.isError || volunteerQuery.isError || organizationQuery.isError);
  const checking = enabled && (guardianQuery.isPending || volunteerQuery.isPending || organizationQuery.isPending);
  const applications = () => router.push({ pathname: '/(online)/account-details', params: { action: 'applications' } });

  return <GlassSurface variant="panel" style={styles.panel}>
    <Text accessibilityRole="header" style={styles.header}>Your roles</Text>
    <RoleRow title="Citizen" detail={user.name} image={photo} status={user.is_verified ? 'Verified' : undefined}
      onPress={onOpenAccount} />
    {guardian && <RoleRow title="Guardian" image={guardianArt}
      detail={guardian.is_approved ? guardian.is_available ? 'On duty' : 'Off duty' : 'Application'}
      status={guardian.document_request?.pending ? 'Action needed' : guardian.is_approved ? 'Approved' : guardian.application_status === 'rejected' ? 'Not approved' : 'Pending review'}
      onPress={onOpenGuardian ?? (() => router.push('/(online)/guardian-status'))} />}
    {volunteer && <RoleRow title="Volunteer" detail="Application" image={volunteerArt}
      status={volunteer.document_request?.pending ? 'Action needed' : formatRole(volunteer.stage)}
      onPress={() => router.push('/(online)/volunteer-status')} />}
    {organization && <RoleRow title={organization.name} detail="Organization" monogram={organization.name}
      status={organization.document_request?.pending ? 'Action needed' : formatRole(organization.stage)}
      onPress={onOpenOrganization} />}
    {checking && <Text accessibilityLiveRegion="polite" style={styles.notice}>Checking your roles…</Text>}
    {offline && <Text style={styles.notice}>Reconnect to check for application updates.</Text>}
    {loadError && <RoleRow title="Couldn’t load every role" detail="Tap to retry" onPress={() => {
      if (guardianQuery.isError) void guardianQuery.refetch();
      if (volunteerQuery.isError) void volunteerQuery.refetch();
      if (organizationQuery.isError) void organizationQuery.refetch();
    }} />}
    <RoleRow title="Role applications" detail="Guardian, Volunteer and Organization" add onPress={applications} />
  </GlassSurface>;
}

function RoleRow({ title, detail, image, monogram, status, add, onPress }: {
  title: string; detail: string; image?: ImageSourcePropType; monogram?: string;
  status?: string; add?: boolean; onPress: () => void;
}) {
  const settled = status === 'Approved' || status === 'Verified';
  return <Pressable accessibilityRole="button" accessibilityLabel={[title, detail, status].filter(Boolean).join(', ')}
    onPress={onPress} style={styles.row}>
    <View style={styles.icon}>
      {image ? <Image source={image} fadeDuration={0} resizeMode="contain" style={styles.image} /> :
        add ? <Plus size={19} color={authColors.ink} /> : monogram ?
          <Text style={styles.title}>{monogram.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</Text> :
          <HomeIcon name="profile" size={20} color={authColors.muted} />}
    </View>
    <View style={styles.copy}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
      {status && !settled && <Text style={styles.detail}>{status}</Text>}
    </View>
    {settled && <BadgeCheck size={19} color="#087263" />}
    {status === 'Pending review' && <Clock3 size={17} color={authColors.muted} />}
    <HomeIcon name="next" size={16} color={authColors.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  panel: { marginTop: 12, borderRadius: 28, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 10 },
  header: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 17, lineHeight: 22, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 9, paddingHorizontal: 2,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: authColors.line },
  icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: authColors.soft, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 15, lineHeight: 19 },
  detail: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 16 },
  notice: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 16, paddingVertical: 8 },
});
