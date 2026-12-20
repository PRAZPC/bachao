// Organization members: list, add by phone number and remove, for people who may manage them.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Pressable,
  Platform,
  Text,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { organizationProfileKey } from '../../components/profile/useRoleApplicationStatus';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, RoleStatusSheet, roleStatusText as styles } from '../../components/profile/RoleStatusSheet';
import { authColors, authFonts } from '../config/authTheme';
import { OrganizationsService } from '../services/api/organization.service';
import type { MyOrganization } from '../services/api/organization.service';
import {
  canRemoveMember,
  describeMemberError,
  phoneLooksValid,
  roleChoices,
  roleLabel,
  sortMembers,
} from '../services/organizationMembers';

type Gate = 'loading' | 'none' | 'ready' | 'error';
type Notice = { kind: 'ok' | 'error'; text: string } | null;

export default function OrganizationMembersScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { from, organization, member, action } = useLocalSearchParams<{
    from?: string; organization?: string; member?: string; action?: string;
  }>();
  const inviting = action === 'invite';
  const directAction = action === 'role' || action === 'remove' ? action : undefined;
  const [gate, setGate] = useState<Gate>('loading');
  const [org, setOrg] = useState<MyOrganization | null>(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [roleFor, setRoleFor] = useState<number | null>(null);
  const [roleDraft, setRoleDraft] = useState<string>();
  const loadSeq = useRef(0);
  const mutation = useRef(false);

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setGate('loading');
    const seq = ++loadSeq.current;
    try {
      const out = await OrganizationsService.getMine(organization);
      if (seq !== loadSeq.current) return; // a newer request is on its way
      const matching = out.organization && (!organization || String(out.organization.id) === organization)
        ? out.organization : null;
      setOrg(matching);
      setGate(matching ? 'ready' : 'none');
    } catch {
      if (seq !== loadSeq.current) return;
      // A failed background refresh keeps what is already on screen.
      setGate((g) => (showSpinner || g === 'loading' ? 'error' : g));
    }
  }, [organization]);

  useEffect(() => {
    void load(true);
  }, [load]);

  // Refresh about every 10 s while the screen is open.
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => void load(false), 10000);
      return () => clearInterval(timer);
    }, [load]),
  );

  const goBack = () => {
    if (from === 'workspace' && organization && (Platform.OS === 'web' || !router.canGoBack())) {
      router.replace({
        pathname: '/(online)/home',
        params: { tab: 'profile', organizationWorkspace: organization, organizationSection: 'members' },
      });
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(online)/home');
    }
  };

  const addMember = async () => {
    if (mutation.current || !org || !mayManage) return;
    if (!phoneLooksValid(phone)) {
      setNotice({ kind: 'error', text: 'Enter the phone number as 10 digits (+977 is optional).' });
      return;
    }
    mutation.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await OrganizationsService.inviteMember(org.id, phone.trim());
      setPhone('');
      setNotice({ kind: 'ok', text: 'Invitation sent. Access begins when they accept.' });
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeMemberError(e, 'add') });
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  };

  const changeRole = async (userId: number, role: string) => {
    if (mutation.current || !org || !mayManage) return;
    mutation.current = true;
    setBusy(true);
    setNotice(null);
    setConfirmId(null);
    try {
      await OrganizationsService.setMemberRole(org.id, userId, role);
      void queryClient.invalidateQueries({ queryKey: organizationProfileKey });
      setRoleFor(null);
      setRoleDraft(undefined);
      if (directAction) {
        goBack();
        return;
      }
      setNotice({ kind: 'ok', text: 'Role changed.' });
      await load(false);
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeMemberError(e, 'role') });
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  };

  // Two taps remove a member: Alert.alert does nothing on web, so the second tap is the confirmation.
  const removeMember = async (userId: number) => {
    if (mutation.current || !org || !mayManage) return;
    if (confirmId !== userId && directAction !== 'remove') {
      setConfirmId(userId);
      return;
    }
    mutation.current = true;
    setBusy(true);
    setNotice(null);
    setConfirmId(null);
    try {
      await OrganizationsService.removeMember(org.id, userId);
      void queryClient.invalidateQueries({ queryKey: organizationProfileKey });
      if (directAction) {
        goBack();
        return;
      }
      setNotice({ kind: 'ok', text: 'Member removed.' });
      await load(false);
    } catch (e: any) {
      setNotice({ kind: 'error', text: describeMemberError(e, 'remove') });
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  };

  const approved = org?.stage === 'approved';
  const mayManage = approved && org?.can_manage_members === true;
  const members = inviting ? [] : sortMembers(org?.members ?? []).filter(person => !directAction || String(person.user_id) === member);
  const directName = directAction ? (members[0]?.name || 'member') : undefined;
  const sheetTitle = inviting ? 'Add a member' : directAction === 'role' ? 'Role for ' + directName :
    directAction === 'remove' ? 'Remove ' + directName + '?' : 'Organization members';

  return (
    <RoleStatusSheet title={sheetTitle} gripName="members" dim={from !== "status"} onBack={goBack}>
      {gate === 'loading' && <ActivityIndicator size="large" color={authColors.red} style={styles.loader} />}
      {gate === 'none' && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {gate === 'error' && (
        <RoleStatusCard>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your organization.</Text>
          <RoleStatusAction label="Try again" onPress={() => load(true)} />
        </RoleStatusCard>
      )}

      {gate === 'ready' && org && (
        <>
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={styles.title}>{org.name}</Text>
            <RoleStatusLabel
              label={approved ? 'Approved' : org.stage.replace(/_/g, ' ')}
              tone={approved ? 'ok' : 'neutral'}
            />
          </View>
          {!approved && <Text style={styles.body}>You can manage members after approval.</Text>}
          {approved && !mayManage && (
            <Text style={styles.body}>You can view members. A member with management permission can make changes.</Text>
          )}
          {notice && <Text accessibilityRole="alert" style={styles.body}>{notice.text}</Text>}

          {mayManage && !directAction && (
            <RoleStatusCard>
              <View style={styles.stack}>
                {!inviting && <Text accessibilityRole="header" style={styles.title}>Add a member</Text>}
                <Text style={styles.body}>Use the phone number on their Bachao account. They’ll receive an invitation to accept.</Text>
                <TextInput
                  accessibilityLabel="Phone number" placeholder="Phone number" style={memberStyles.phone}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  autoCorrect={false}
                  maxLength={20}
                  editable={!busy}
                />
                <RoleStatusAction label="Send invitation" onPress={addMember} disabled={busy || !phone.trim()} />
              </View>
            </RoleStatusCard>
          )}

          {approved && !inviting && !directAction && (
            <Text accessibilityRole="header" style={styles.title}>Members ({members.length})</Text>
          )}
          {approved && !inviting && members.length === 0 && <Text style={styles.body}>{directAction ? 'This member is no longer available.' : 'No members yet.'}</Text>}

          {members.map((member) => {
            const id = member.user_id;
            const name = member.name || 'Unnamed member';
            const roles = mayManage ? roleChoices(org, member) : [];
            const removable = mayManage && canRemoveMember(org, member);
            return (
              <RoleStatusCard key={id}>
                <View style={styles.stack}>
                  {!directAction && <>
                    <Text style={styles.title}>{name}</Text>
                    <RoleStatusLabel label={roleLabel(member.role)} tone="neutral" />
                    <Text style={styles.body}>{member.phone_number || 'No phone number'}</Text>
                  </>}

                  {removable && (confirmId === id || directAction === 'remove') ? (
                    <>
                      <Text style={styles.body}>They’ll lose access to this organization’s alerts and incidents.</Text>
                      <RoleStatusAction label="Confirm removal" variant="danger" disabled={busy} onPress={() => removeMember(id)} />
                      <RoleStatusAction label="Keep member" variant="ghost" disabled={busy} onPress={directAction ? goBack : () => setConfirmId(null)} />
                    </>
                  ) : (roleFor === id || directAction === 'role') && roles.length > 0 ? (
                    <>
                      <View style={memberStyles.roleOptions}>
                        {[member.role, ...roles].map(role => {
                          const selected = (roleDraft ?? member.role) === role;
                          return <Pressable accessibilityRole="button" key={role}
                            accessibilityState={{ selected, disabled: busy }} disabled={busy}
                            style={[memberStyles.roleChip, selected && memberStyles.roleSelected]}
                            onPress={() => setRoleDraft(role)}>
                            <Text style={[memberStyles.roleText, selected && memberStyles.roleSelectedText]}>{roleLabel(role)}</Text>
                          </Pressable>;
                        })}
                      </View>
                      <RoleStatusAction label="Save role" disabled={busy || !roleDraft || !roles.includes(roleDraft)}
                        onPress={() => { if (roleDraft && roles.includes(roleDraft)) void changeRole(id, roleDraft); }} />
                      <RoleStatusAction label="Cancel role change" variant="ghost" disabled={busy}
                        onPress={directAction ? goBack : () => { setRoleFor(null); setRoleDraft(undefined); }} />
                    </>
                  ) : directAction ? (
                    <Text style={styles.body}>This action is unavailable for this member.</Text>
                  ) : (
                    <>
                      {roles.length > 0 && (
                        <RoleStatusAction
                          label="Change role"
                          variant="secondary"
                          disabled={busy}
                          onPress={() => {
                            setConfirmId(null);
                            setRoleFor(id);
                            setRoleDraft(undefined);
                          }}
                        />
                      )}
                      {removable && (
                        <RoleStatusAction
                          label="Remove member"
                          variant="ghost"
                          disabled={busy}
                          onPress={() => {
                            setRoleFor(null);
                            setRoleDraft(undefined);
                            setConfirmId(id);
                          }}
                        />
                      )}
                    </>
                  )}
                </View>
              </RoleStatusCard>
            );
          })}
        </>
      )}
    </RoleStatusSheet>
  );
}

const memberStyles = StyleSheet.create({
  roleOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleChip: { minHeight: 44, minWidth: 58, paddingHorizontal: 13, borderRadius: 23, borderWidth: 1,
    borderColor: authColors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: authColors.white },
  roleSelected: { backgroundColor: authColors.ink, borderColor: authColors.ink },
  roleText: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 13, textTransform: 'capitalize' },
  roleSelectedText: { color: authColors.white },
  phone: { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: authColors.white, paddingHorizontal: 14, color: authColors.ink,
    fontFamily: authFonts.body, fontSize: 14 },
});
