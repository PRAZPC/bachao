import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { ApiClientError } from '../../app/services/api/client';
import { OrganizationsService, type OrganizationInvitation } from '../../app/services/api/organization.service';
import { RoleStatusAction } from './RoleStatusSheet';

export function OrganizationInvitations({ invitations, offline, onResponse }: {
  invitations: OrganizationInvitation[]; offline: boolean;
  onResponse: (invitation: OrganizationInvitation, decision: 'accepted' | 'declined') => void;
}) {
  const busy = useRef(false);
  const [pending, setPending] = useState<number>();
  const [notice, setNotice] = useState('');
  if (!invitations.length) return null;

  async function respond(invitation: OrganizationInvitation, decision: 'accepted' | 'declined') {
    if (offline || busy.current) return;
    busy.current = true;
    setPending(invitation.id);
    setNotice('');
    try {
      await OrganizationsService.respondToInvitation(invitation.id, decision);
      onResponse(invitation, decision);
    } catch (error) {
      const reason = error instanceof ApiClientError ? error.data?.detail : undefined;
      setNotice(typeof reason === 'string' ? reason : 'Couldn’t update this invitation. Try again.');
    } finally {
      busy.current = false;
      setPending(undefined);
    }
  }

  return <View style={styles.list}>
    <Text accessibilityRole="header" style={styles.heading}>Invitations</Text>
    {invitations.map(invitation => <View key={invitation.id} style={styles.card}>
      <Text style={styles.name}>{invitation.name}</Text>
      <Text style={styles.detail}>You were invited to join this organization.</Text>
      <View style={styles.actions}>
        <View style={styles.action}>
          <RoleStatusAction label="Decline" variant="secondary" disabled={offline || pending !== undefined}
            onPress={() => void respond(invitation, 'declined')} />
        </View>
        <View style={styles.action}>
          <RoleStatusAction label={pending === invitation.id ? 'Updating…' : 'Join'} disabled={offline || pending !== undefined}
            onPress={() => void respond(invitation, 'accepted')} />
        </View>
      </View>
    </View>)}
    {(offline || notice) && <Text accessibilityLiveRegion="polite" style={styles.detail}>
      {offline ? 'Reconnect to respond to invitations.' : notice}
    </Text>}
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  heading: { fontFamily: authFonts.bold, fontSize: 13, color: authColors.muted, marginLeft: 3, marginTop: 4 },
  card: { borderRadius: 22, padding: 13, gap: 5, backgroundColor: '#FFFFFFBF', borderWidth: 1, borderColor: authColors.line },
  name: { fontFamily: authFonts.bold, fontSize: 15, color: authColors.ink },
  detail: { fontFamily: authFonts.body, fontSize: 12, color: authColors.muted, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 5 },
  action: { flex: 1, minWidth: 0 },
});
