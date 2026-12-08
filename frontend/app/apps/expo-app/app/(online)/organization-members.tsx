// Organization members: list, add by phone number and remove, for people who may manage them.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppBar, Button, Card, Field, StatusChip } from '../../components/ui';
import { colors, spacing, typography } from '../config/theme';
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
  const [gate, setGate] = useState<Gate>('loading');
  const [org, setOrg] = useState<MyOrganization | null>(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [roleFor, setRoleFor] = useState<number | null>(null);
  const loadSeq = useRef(0);
  const mutation = useRef(false);

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) setGate('loading');
    const seq = ++loadSeq.current;
    try {
      const out = await OrganizationsService.getMine();
      if (seq !== loadSeq.current) return; // a newer request is on its way
      setOrg(out.organization);
      setGate(out.organization ? 'ready' : 'none');
    } catch {
      if (seq !== loadSeq.current) return;
      // A failed background refresh keeps what is already on screen.
      setGate((g) => (showSpinner || g === 'loading' ? 'error' : g));
    }
  }, []);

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
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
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
      await OrganizationsService.addMember(org.id, phone.trim());
      setPhone('');
      setNotice({ kind: 'ok', text: 'Member added.' });
      await load(false);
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
      setRoleFor(null);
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
    if (confirmId !== userId) {
      setConfirmId(userId);
      return;
    }
    mutation.current = true;
    setBusy(true);
    setNotice(null);
    setConfirmId(null);
    try {
      await OrganizationsService.removeMember(org.id, userId);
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
  const members = sortMembers(org?.members ?? []);

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Organization members" onBack={goBack} />
      {gate === 'loading' && <ActivityIndicator size="large" color={colors.text} style={styles.loader} />}
      {gate === 'none' && (
        <Text style={[styles.body, styles.loader]}>This account does not belong to an organization.</Text>
      )}
      {gate === 'error' && (
        <View style={styles.content}>
          <Text accessibilityRole="alert" style={styles.body}>Could not load your organization.</Text>
          <Button label="Try again" onPress={() => load(true)} fullWidth />
        </View>
      )}

      {gate === 'ready' && org && (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.stack}>
            <Text accessibilityRole="header" style={styles.title}>{org.name}</Text>
            <StatusChip
              label={approved ? 'Approved' : org.stage.replace(/_/g, ' ')}
              tone={approved ? 'ok' : 'neutral'}
            />
          </View>
          {!approved && <Text style={styles.body}>You can manage members after approval.</Text>}
          {approved && !mayManage && (
            <Text style={styles.body}>You can view members. A member with management permission can make changes.</Text>
          )}
          {notice && <Text accessibilityRole="alert" style={styles.body}>{notice.text}</Text>}

          {mayManage && (
            <Card>
              <View style={styles.stack}>
                <Text accessibilityRole="header" style={styles.title}>Add a member</Text>
                <Text style={styles.body}>Use the phone number on their existing Bachao account.</Text>
                <Field
                  label="Phone number"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  autoCorrect={false}
                  maxLength={20}
                  editable={!busy}
                />
                <Button label="Add member" onPress={addMember} disabled={busy || !phone.trim()} fullWidth />
              </View>
            </Card>
          )}

          {approved && (
            <Text accessibilityRole="header" style={styles.title}>Members ({members.length})</Text>
          )}
          {approved && members.length === 0 && <Text style={styles.body}>No members yet.</Text>}

          {members.map((member) => {
            const id = member.user_id;
            const name = member.name || 'Unnamed member';
            const roles = mayManage ? roleChoices(org, member) : [];
            const removable = mayManage && canRemoveMember(org, member);
            return (
              <Card key={id}>
                <View style={styles.stack}>
                  <Text style={styles.title}>{name}</Text>
                  <StatusChip label={roleLabel(member.role)} tone="neutral" />
                  <Text style={styles.body}>{member.phone_number || 'No phone number'}</Text>

                  {removable && confirmId === id ? (
                    <>
                      <Text style={styles.body}>Remove {name} from this organization?</Text>
                      <Button label="Confirm removal" variant="danger" disabled={busy} onPress={() => removeMember(id)} fullWidth />
                      <Button label="Keep member" variant="ghost" disabled={busy} onPress={() => setConfirmId(null)} fullWidth />
                    </>
                  ) : roleFor === id && roles.length > 0 ? (
                    <>
                      {roles.map((role) => (
                        <Button
                          key={role}
                          label={'Make ' + roleLabel(role)}
                          variant="secondary"
                          disabled={busy}
                          onPress={() => changeRole(id, role)}
                          fullWidth
                        />
                      ))}
                      <Button label="Cancel role change" variant="ghost" disabled={busy} onPress={() => setRoleFor(null)} fullWidth />
                    </>
                  ) : (
                    <>
                      {roles.length > 0 && (
                        <Button
                          label="Change role"
                          variant="secondary"
                          disabled={busy}
                          onPress={() => {
                            setConfirmId(null);
                            setRoleFor(id);
                          }}
                          fullWidth
                        />
                      )}
                      {removable && (
                        <Button
                          label="Remove member"
                          variant="ghost"
                          disabled={busy}
                          onPress={() => {
                            setRoleFor(null);
                            setConfirmId(id);
                          }}
                          fullWidth
                        />
                      )}
                    </>
                  )}
                </View>
              </Card>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loader: { margin: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  stack: { gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
});
