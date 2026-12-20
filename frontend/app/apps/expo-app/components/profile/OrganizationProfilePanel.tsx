import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { authColors, authFonts } from '../../app/config/authTheme';
import { OrganizationsService, type MyOrganization, type OrganizationIncident } from '../../app/services/api/organization.service';
import { homeCategories, homeProblems } from '../../app/data/homeEmergencies';
import { minutesAgo } from '../../app/services/guardianIncidents';
import { getIncidentType } from '../../app/utils/smsEncoder';
import { canRemoveMember, roleChoices, sortMembers } from '../../app/services/organizationMembers';
import { formatRole } from '../../app/services/profile-display';
import { HomeIcon } from '../home/HomeIcon';
import { GlassSurface } from '../ui/GlassSurface';
import { OrganizationLogo } from './OrganizationLogo';
import { OrganizationMembership, OrganizationSettings } from './OrganizationSettings';

const sections = ['Overview', 'Alerts', 'Members', 'Settings'] as const;
const incidentCards = new Map<string, (typeof homeCategories)[number]>(homeCategories.map(item => [getIncidentType(item.code).apiType, item] as const));
const stateLabel: Record<string, string> = { active: 'New', in_progress: 'Open', resolved: 'Closed', cancelled: 'Cancelled' };
type Section = typeof sections[number];

export function OrganizationProfilePanel({ organization, logo, userId, session, active, offline, onLeave, onConfirmVisible, initialSection = 'Overview' }: {
  organization: MyOrganization; logo?: string | null; userId: number; session: number; active: boolean; offline: boolean; onLeave: () => void; onConfirmVisible: (visible: boolean) => void; initialSection?: Section;
}) {
  const router = useRouter();
  const [section, setSection] = useState<Section>(initialSection);
  const approved = organization.stage === 'approved';
  const member = organization.members?.find(person => person.user_id === userId);
  const role = organization.is_owner ? 'Owner' : member ? formatRole(member.role) : 'Member';
  const previousRole = useRef(role);
  const [roleChanged, setRoleChanged] = useState(false);
  useEffect(() => {
    if (role === previousRole.current) return;
    previousRole.current = role;
    setRoleChanged(true);
  }, [role]);
  const canLoad = active && approved && !offline;
  const access = useQuery({
    queryKey: ['profile', 'organization-workspace-access', session, organization.id],
    queryFn: () => OrganizationsService.getAbilities(organization.id),
    enabled: canLoad, retry: false, refetchInterval: canLoad ? 10_000 : false,
  });
  const abilities = !access.isError && access.data?.organization?.id === organization.id ? access.data : null;
  const canReceive = !!abilities?.can_receive_alerts;
  const incidents = useQuery({
    queryKey: ['profile', 'organization-workspace-incidents', session, organization.id, section === 'Alerts'],
    queryFn: () => OrganizationsService.getIncidents(organization.id, section === 'Alerts'),
    enabled: canLoad && canReceive && section !== 'Members' && section !== 'Settings',
    retry: false,
    refetchInterval: canLoad && canReceive && (section === 'Overview' || section === 'Alerts') ? 10_000 : false,
  });
  const inbox = incidents.data?.organization.id === organization.id ? incidents.data : undefined;
  const rows = inbox?.incidents ?? [];
  const closed = inbox?.closed_incidents ?? [];
  const members = sortMembers(organization.members ?? []);
  const countsAvailable = !offline && canReceive && incidents.isSuccess;
  const openIncident = (incident: OrganizationIncident) => router.push({
    pathname: '/(online)/organization-alerts',
    params: { incident: String(incident.id), organization: String(organization.id),
      history: incident.status === 'resolved' || incident.status === 'cancelled' ? '1' : undefined },
  });
  const openMemberAction = (memberId: number, action: 'role' | 'remove') => router.push({
    pathname: '/(online)/organization-members',
    params: { organization: String(organization.id), member: String(memberId), action, from: 'workspace' },
  });
  const status = () => router.push({
    pathname: '/(online)/organization-status', params: { organization: String(organization.id) },
  });

  function alertList() {
    if (offline) return <Text style={styles.detail}>Reconnect to check current incidents.</Text>;
    if (access.isError || incidents.isError) return <WorkspaceRow title="Couldn’t load incidents" detail="Tap to retry"
      onPress={() => { if (access.isError) void access.refetch(); else void incidents.refetch(); }} />;
    if (access.isPending || (canReceive && incidents.isPending)) {
      return <Text accessibilityLiveRegion="polite" style={styles.detail}>Checking incidents…</Text>;
    }
    if (!canReceive) return <Text style={styles.detail}>Your organization role doesn’t receive alerts.</Text>;
    const renderIncident = (incident: OrganizationIncident) => {
      const card = incidentCards.get(incident.type);
      const problem = incident.sub_type && homeProblems.find(item => item.subType === incident.sub_type);
      const age = incident.created_at && minutesAgo(incident.created_at, Date.now());
      const detail = [incident.external_id, typeof age === 'number' ? age === 0 ? 'Just reported' : age + ' min ago' : '']
        .filter(Boolean).join(' · ');
      return <WorkspaceRow key={incident.id} title={(problem && problem.title) || card?.title || formatRole(incident.type)} detail={detail}
        badge={stateLabel[incident.status] ?? formatRole(incident.status)} status={incident.status} image={card?.image}
        onPress={abilities?.can_view_details || abilities?.can_update_status ? () => openIncident(incident) : undefined} />;
    };
    return <>
      {rows.length ? (section === 'Overview' ? rows.slice(0, 3) : rows).map(renderIncident) :
        <Text style={styles.detail}>No active incidents.</Text>}
      {section === 'Alerts' && closed.length > 0 && <>
        <Text accessibilityRole="header" style={[styles.title, styles.closedTitle]}>Recently closed</Text>
        {closed.map(renderIncident)}
      </>}
    </>;
  }

  return <View style={styles.group}>
    <GlassSurface variant="panel" style={styles.identity}>
      <OrganizationLogo name={organization.name} uri={logo} size={62} />
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.name}>{organization.name}</Text>
        <View style={styles.badges}>
          <Text style={[styles.badge, approved ? styles.approved : styles.pending]}>
            {approved ? 'Verified' : organization.stage === 'rejected' ? 'Declined' : 'Pending review'}
          </Text>
          <Text style={[styles.badge, organization.is_owner && styles.pending]}>{role}</Text>
        </View>
      </View>
    </GlassSurface>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}
      accessibilityRole="tablist" accessibilityLabel="Organization sections">
      {sections.map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: section === item }}
        onPress={() => setSection(item)} style={[styles.tab, section === item && styles.selected]}>
        <Text style={[styles.tabText, section === item && styles.selectedText]}>{item}</Text>
      </Pressable>)}
    </ScrollView>
    {roleChanged && <View accessibilityLiveRegion="polite" style={styles.roleNotice}>
      <Text style={[styles.label, styles.roleNoticeText]}>Your role changed to {role}.</Text>
    </View>}
    {!approved ? <GlassSurface variant="panel" style={styles.panel}>
      <Text style={styles.title}>{organization.stage === 'rejected' ? 'Application declined' : 'Under review'}</Text>
      <Text style={styles.detail}>{organization.stage === 'rejected' ? 'Open your application to see the decision.' :
        'Incidents and members unlock after approval.'}</Text>
      <WorkspaceRow title="View application" onPress={status} />
    </GlassSurface> : <>
      {section === 'Overview' && <View style={styles.metrics}>
        <Metric label="Members" value={organization.members?.length} tone="lavender" />
        <Metric label="Active now" value={countsAvailable ? inbox?.active_count ?? rows.length : undefined} tone="mint" />
        <Metric label="Handled" value={countsAvailable ? inbox?.handled_count : undefined} tone="sand" />
      </View>}
      {(section === 'Overview' || section === 'Alerts') && <GlassSurface variant="panel" style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>{section === 'Overview' ? 'Needs attention' : 'Incidents'}</Text>
        {alertList()}
      </GlassSurface>}
      {section === 'Overview' && <GlassSurface variant="panel" style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>About</Text>
        {organization.zone && <View style={styles.row}><View style={styles.copy}>
          <Text style={styles.detail}>Area</Text><Text style={styles.label}>{organization.zone}</Text>
        </View></View>}
        <View style={styles.row}><View style={styles.copy}>
          <Text style={styles.detail}>Type</Text><Text style={styles.label}>{organization.organization_type}</Text>
        </View></View>
      </GlassSurface>}
      {section === 'Members' && <GlassSurface variant="panel" style={styles.panel}>
        <View style={styles.panelHeading}>
          <Text accessibilityRole="header" style={styles.title}>Members</Text>
          <Text style={styles.detail}>{members.length} {members.length === 1 ? 'person' : 'people'}</Text>
        </View>
        {members.map(person => {
          const name = person.name || 'Organization member';
          return <View key={person.user_id} style={[styles.row, styles.memberRow]}>
            <OrganizationLogo name={name} size={46} round />
            <View style={styles.copy}>
              <Text style={styles.label}>{name}</Text>
              <Text style={styles.detail}>{formatRole(person.role)}</Text>
            </View>
            {!offline && roleChoices(organization, person).length > 0 &&
              <Pressable accessibilityRole="button" accessibilityLabel={`Change role for ${name}`}
                onPress={() => openMemberAction(person.user_id, 'role')} style={styles.rowAction}>
                <Pencil size={17} color={authColors.ink} />
              </Pressable>}
            {!offline && canRemoveMember(organization, person) &&
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`}
                onPress={() => openMemberAction(person.user_id, 'remove')} style={[styles.rowAction, styles.removeAction]}>
                <Trash2 size={17} color={authColors.red} />
              </Pressable>}
          </View>;
        })}
        {organization.can_manage_members && !offline && <Pressable accessibilityRole="button" accessibilityLabel="Add a member"
          style={[styles.row, styles.memberRow]} onPress={() => router.push({
            pathname: '/(online)/organization-members', params: { organization: String(organization.id), action: 'invite', from: 'workspace' },
          })}>
          <View style={[styles.rowAction, styles.addAction]}><Plus size={18} color={authColors.ink} /></View>
          <Text style={[styles.copy, styles.label]}>Add a member</Text>
          <HomeIcon name="next" size={16} color={authColors.muted} />
        </Pressable>}
      </GlassSurface>}
      {section === 'Settings' && <OrganizationSettings key={organization.id} organization={organization}
        session={session} logo={logo} offline={offline} onOpenStatus={status} />}
      {(section === 'Settings' || (section === 'Overview' && !organization.is_owner)) &&
        <OrganizationMembership organization={organization} session={session} logo={logo} offline={offline}
          role={role} onLeave={onLeave} onOpenMembers={() => setSection('Members')} onConfirmVisible={onConfirmVisible} />}

    </>}
  </View>;
}

function Metric({ label, value, tone }: { label: string; value?: number; tone: 'lavender' | 'mint' | 'sand' }) {
  return <GlassSurface variant="card" tone={tone} style={[styles.panel, styles.copy, styles.metricPanel]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.count}>{value ?? '—'}</Text>
  </GlassSurface>;
}

function WorkspaceRow({ title, detail, badge, status, image, onPress }: {
  title: string; detail?: string; badge?: string; status?: string; image?: ImageSourcePropType; onPress?: () => void;
}) {
  const contents = <>
    {!!image && <Image source={image} resizeMode="contain" fadeDuration={0} style={styles.incidentArt} />}
    <View style={styles.copy}><Text style={styles.label}>{title}</Text>
      {!!detail && <Text style={styles.detail}>{detail}</Text>}</View>
    {badge && <Text style={[styles.badge, status === 'in_progress' && styles.approved, status === 'active' && styles.fresh]}>{badge}</Text>}
    {onPress && <HomeIcon name="next" size={16} color={authColors.muted} />}
  </>;
  return onPress ? <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">{contents}</Pressable>
    : <View style={styles.row}>{contents}</View>;
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  identity: { minHeight: 146, borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 24, lineHeight: 28 },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  badge: { color: authColors.muted, fontFamily: authFonts.bold, borderRadius: 22, overflow: 'hidden',
    backgroundColor: authColors.soft, fontSize: 11, paddingHorizontal: 9, paddingVertical: 4 },
  approved: { color: '#087263', backgroundColor: '#E4F4EF' },
  fresh: { color: '#775000', backgroundColor: '#FFF0CD' },
  pending: { color: '#822C1C', backgroundColor: '#F9D8CA' },
  tabs: { gap: 8, paddingVertical: 2, flexGrow: 1 },
  tab: { minHeight: 44, flexGrow: 1, borderRadius: 22, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFDB', paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 13 },
  selected: { backgroundColor: '#F9D8CA', borderColor: '#F2C5B3' },
  selectedText: { color: '#822C1C' },
  incidentArt: { width: 48, height: 48 },
  metricPanel: { minHeight: 112, paddingHorizontal: 13, justifyContent: 'center' },
  metrics: { flexDirection: 'row', gap: 10 },
  count: { fontFamily: authFonts.wordmark, fontSize: 38, color: authColors.ink },
  panel: { borderRadius: 28, padding: 20, gap: 6 },
  title: { fontFamily: authFonts.bold, fontSize: 17, lineHeight: 23, color: authColors.ink, marginBottom: 3 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: authColors.line },
  panelHeading: { flexDirection: 'row', gap: 8, justifyContent: 'space-between', alignItems: 'center' },
  closedTitle: { marginTop: 14 },
  roleNotice: { backgroundColor: '#FFF0CD', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12 },
  roleNoticeText: { color: '#775000' },
  memberRow: { minHeight: 68, paddingVertical: 8 },
  rowAction: { minWidth: 48, minHeight: 48, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEECE7' },
  removeAction: { backgroundColor: '#F9E3D7' },
  addAction: { backgroundColor: 'transparent', borderStyle: 'dashed', borderWidth: 1, borderColor: '#C6C4BF' },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 19 },
  detail: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
});
