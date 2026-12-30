import { useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import { OrganizationsService } from '../../app/services/api/organization.service';
import { roleLabel, sortMembers } from '../../app/services/organizationMembers';
import { HomeIcon } from '../home/HomeIcon';

export function OrganizationMembersList({ organizationId, active, onManage }: { organizationId: number; active: boolean; onManage: () => void }) {
  const focused = useIsFocused();
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const query = useQuery({
    queryKey: ['organization-member-list', session, organizationId],
    queryFn: async () => (await OrganizationsService.getMine(organizationId)).organization,
    enabled: active && focused,
    retry: false,
    gcTime: 0,
  });
  if (query.isPending) return <ActivityIndicator accessibilityLabel="Loading members" color={authColors.red} />;
  if (query.isError) return (
    <Pressable accessibilityRole="button" onPress={() => { void query.refetch(); }} style={styles.row}>
      <Text style={styles.label}>Couldn’t load members. Retry</Text>
    </Pressable>
  );
  if (!query.data || query.data.id !== organizationId || !Array.isArray(query.data.members)) {
    return <Text style={styles.copy}>Your organization role can’t open this view. Ask an organization admin.</Text>;
  }
  const members = sortMembers(query.data.members);
  return (
    <View style={styles.list}>
      {members.length ? members.map(member => (
        <View key={member.user_id} style={styles.row}>
          <View style={styles.avatar}><HomeIcon size={23} name="profile" /></View>
          <View style={styles.body}>
            <Text style={styles.label}>{member.name || 'Organization member'}</Text>
            <Text style={styles.copy}>{roleLabel(member.role)}</Text>
          </View>
          <Text style={styles.badge}>Member</Text>
        </View>
      )) : <View style={styles.row}>
        <View style={styles.body}><Text style={styles.label}>No members yet</Text><Text style={styles.copy}>New members appear here.</Text></View>
      </View>}
      {query.data.can_manage_members && <Pressable accessibilityRole="button" style={styles.manage} onPress={onManage}>
        <Text style={styles.label}>Manage members</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, borderWidth: 1,
    borderColor: authColors.line, backgroundColor: '#FFFFFFBF', padding: 12 },
  avatar: { width: 54, height: 54, borderRadius: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: authColors.soft },
  body: { flex: 1 },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  copy: { fontFamily: authFonts.body, fontSize: 13, color: authColors.muted },
  badge: { fontFamily: authFonts.bold, fontSize: 11, color: '#0A6B5E', backgroundColor: '#E4F5F1', padding: 5,
    overflow: 'hidden', borderRadius: 12 },
  manage: { minHeight: 48, backgroundColor: '#1111130F', borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
