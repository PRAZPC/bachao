import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { authColors, authFonts } from '../../app/config/authTheme';
import { OrganizationsService, type MyOrganization, type OrganizationIncident } from '../../app/services/api/organization.service';
import { formatRole } from '../../app/services/profile-display';
import { HomeIcon } from '../home/HomeIcon';
import { GlassSurface } from '../ui/GlassSurface';
import { OrganizationSettings } from './OrganizationSettings';

const sections = ['Overview', 'Alerts', 'Members', 'Settings'] as const;
type Section = typeof sections[number];

export function organizationInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
}

export function OrganizationProfilePanel({ organization, userId, session, active, offline }: {
  organization: MyOrganization; userId: number; session: number; active: boolean; offline: boolean;
}) {
  const router = useRouter();
  const [section, setSection] = useState<Section>('Overview');
  const approved = organization.stage === 'approved';
  const member = organization.members?.find(person => person.user_id === userId);
  const role = organization.is_owner ? 'Owner' : member ? formatRole(member.role) : 'Member';
  const canLoad = active && approved && !offline;
  const access = useQuery({
    queryKey: ['profile', 'organization-workspace-access', session, organization.id],
    queryFn: () => OrganizationsService.getAbilities(),
    enabled: canLoad, retry: false, refetchInterval: canLoad ? 10_000 : false,
  });
  const abilities = !access.isError && access.data?.organization?.id === organization.id ? access.data : null;
  const canReceive = !!abilities?.can_receive_alerts;
  const incidents = useQuery({
    queryKey: ['profile', 'organization-workspace-incidents', session, organization.id],
    queryFn: () => OrganizationsService.getIncidents(),
    enabled: canLoad && canReceive && section !== 'Members' && section !== 'Settings',
    retry: false,
    refetchInterval: canLoad && canReceive && (section === 'Overview' || section === 'Alerts') ? 10_000 : false,
  });
  const rows = incidents.data?.organization.id === organization.id ? incidents.data.incidents : [];
  const openIncident = (incident: OrganizationIncident) => router.push({
    pathname: '/(online)/organization-alerts', params: { incident: String(incident.id) },
  });
  const status = () => router.push('/(online)/organization-status');

  function alertList() {
    if (offline) return <Text style={styles.detail}>Reconnect to check current incidents.</Text>;
    if (access.isError || incidents.isError) return <WorkspaceRow title="Couldn’t load incidents" detail="Tap to retry"
      onPress={() => { if (access.isError) void access.refetch(); else void incidents.refetch(); }} />;
    if (access.isPending || (canReceive && incidents.isPending)) {
      return <Text accessibilityLiveRegion="polite" style={styles.detail}>Checking incidents…</Text>;
    }
    if (!canReceive) return <Text style={styles.detail}>Your organization role doesn’t receive alerts.</Text>;
    if (!rows.length) return <Text style={styles.detail}>No active incidents.</Text>;
    return (section === 'Overview' ? rows.slice(0, 3) : rows).map(incident => (
      <WorkspaceRow key={incident.id} title={formatRole(incident.type)} detail={incident.external_id}
        badge={formatRole(incident.status)}
        onPress={abilities?.can_view_details || abilities?.can_update_status ? () => openIncident(incident) : undefined} />
    ));
  }

  return <View style={styles.group}>
    <GlassSurface variant="panel" style={styles.identity}>
      <View style={styles.monogram}><Text style={styles.initials}>{organizationInitials(organization.name)}</Text></View>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.name}>{organization.name}</Text>
        <View style={styles.badges}>
          <Text style={[styles.badge, approved ? styles.approved : styles.pending]}>
            {approved ? 'Verified' : formatRole(organization.stage)}
          </Text>
          <Text style={styles.badge}>{role}</Text>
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
    {!approved ? <GlassSurface variant="panel" style={styles.panel}>
      <Text style={styles.title}>{organization.stage === 'rejected' ? 'Application declined' : 'Under review'}</Text>
      <Text style={styles.detail}>{organization.stage === 'rejected' ? 'Open your application to see the decision.' :
        'Incidents and members unlock after approval.'}</Text>
      <WorkspaceRow title="View application" onPress={status} />
    </GlassSurface> : <>
      {section === 'Overview' && <View style={styles.metrics}>
        <Metric label="Members" value={organization.members?.length} tone="lavender" />
        <Metric label="Active now" value={!offline && canReceive && incidents.isSuccess ? rows.length : undefined} tone="mint" />
      </View>}
      {(section === 'Overview' || section === 'Alerts') && <GlassSurface variant="panel" style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>{section === 'Overview' ? 'Needs attention' : 'Incidents'}</Text>
        {alertList()}
      </GlassSurface>}
      {section === 'Overview' && <GlassSurface variant="panel" style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>About</Text>
        {organization.zone && <WorkspaceRow title={organization.zone} detail="Area" />}
        <WorkspaceRow title={organization.organization_type} detail="Type" />
      </GlassSurface>}
      {section === 'Members' && <GlassSurface variant="panel" style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>Members</Text>
        {(organization.members ?? []).map(person => <WorkspaceRow key={person.user_id}
          title={person.name || 'Organization member'} detail={formatRole(person.role)} />)}
        {organization.can_manage_members && !offline && <WorkspaceRow title="Manage members"
          detail="Add members, change roles or remove access" onPress={() => router.push('/(online)/organization-members')} />}
      </GlassSurface>}
      {section === 'Settings' && <OrganizationSettings key={organization.id} organization={organization}
        session={session} offline={offline} role={role} onOpenStatus={status} />}
    </>}
  </View>;
}

function Metric({ label, value, tone }: { label: string; value?: number; tone: 'lavender' | 'mint' }) {
  return <GlassSurface variant="card" tone={tone} style={[styles.panel, styles.copy]}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.count}>{value ?? '—'}</Text>
  </GlassSurface>;
}

function WorkspaceRow({ title, detail, badge, onPress }: { title: string; detail?: string; badge?: string; onPress?: () => void }) {
  const contents = <>
    <View style={styles.copy}><Text style={styles.label}>{title}</Text>
      {!!detail && <Text style={styles.detail}>{detail}</Text>}</View>
    {badge && <Text style={styles.badge}>{badge}</Text>}
    {onPress && <HomeIcon name="next" size={16} color={authColors.muted} />}
  </>;
  return onPress ? <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">{contents}</Pressable>
    : <View style={styles.row}>{contents}</View>;
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  identity: { borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  monogram: { width: 62, height: 62, borderRadius: 20, backgroundColor: '#EDEBFA', alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#363B7C', fontFamily: authFonts.bold, fontSize: 22 },
  name: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 24, lineHeight: 28 },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 3 },
  badge: { color: authColors.muted, fontFamily: authFonts.bold, borderRadius: 22, overflow: 'hidden',
    backgroundColor: authColors.soft, fontSize: 11, paddingHorizontal: 9, paddingVertical: 4 },
  approved: { color: '#087263', backgroundColor: '#E4F4EF' },
  pending: { color: '#822C1C', backgroundColor: '#F9D8CA' },
  tabs: { gap: 8, paddingVertical: 2 },
  tab: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFDB', paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 13 },
  selected: { backgroundColor: '#F9D8CA', borderColor: '#F2C5B3' },
  selectedText: { color: '#822C1C' },
  metrics: { flexDirection: 'row', gap: 10 },
  count: { fontFamily: authFonts.wordmark, fontSize: 38, color: authColors.ink },
  panel: { borderRadius: 28, padding: 20, gap: 6 },
  title: { fontFamily: authFonts.bold, fontSize: 17, lineHeight: 23, color: authColors.ink, marginBottom: 3 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: authColors.line },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 19 },
  detail: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
});
