// Organization members: list, add by phone number and remove, for people who may manage them.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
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
    if (busy || !org) return;
    if (!phoneLooksValid(phone)) {
      setNotice({ kind: 'error', text: 'Enter the phone number as 10 digits (+977 is optional).' });
      return;
    }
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
      setBusy(false);
    }
  };

  const changeRole = async (userId: number, role: string) => {
    if (busy || !org) return;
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
      setBusy(false);
    }
  };

  // Two taps remove a member: Alert.alert does nothing on web, so the second tap is the confirmation.
  const removeMember = async (userId: number) => {
    if (busy || !org) return;
    if (confirmId !== userId) {
      setConfirmId(userId);
      return;
    }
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
      setBusy(false);
    }
  };

  const approved = org?.stage === 'approved';
  const mayManage = approved && org?.can_manage_members === true;
  const members = sortMembers(org?.members ?? []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} style={styles.backButton}>
          <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Organization members</Text>
      </View>

      {gate === 'loading' && <ActivityIndicator size="large" color={Colors.primary} style={styles.loader} />}

      {gate === 'none' && <Text style={styles.plain}>This account does not belong to an organization.</Text>}

      {gate === 'error' && (
        <View style={styles.pad}>
          <Text style={styles.plain}>Could not load your organization.</Text>
          <TouchableOpacity onPress={() => load(true)} style={styles.button}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      {gate === 'ready' && org && (
        <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{org.name}</Text>
            <Text style={styles.muted}>
              {org.organization_type} - {org.stage.replace(/_/g, ' ')}
            </Text>
          </View>

          {!approved && (
            <Text style={styles.plain}>Members can be managed once Bachao has approved the organization.</Text>
          )}

          {notice && (
            <View style={notice.kind === 'ok' ? styles.noticeOk : styles.noticeError}>
              <Text style={styles.noticeText}>{notice.text}</Text>
            </View>
          )}

          {mayManage && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Add a member</Text>
              <Text style={styles.muted}>The person must already have a Bachao account.</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Phone number"
                keyboardType="phone-pad"
                autoCorrect={false}
                maxLength={20}
                style={styles.input}
              />
              <View style={styles.row}>
                <TouchableOpacity disabled={busy} onPress={addMember} style={styles.button}>
                  <Text style={styles.buttonText}>Add member</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {approved && !mayManage && (
            <Text style={styles.muted}>Only the owner, or a member with permission, can change this list.</Text>
          )}

          {approved && <Text style={styles.sectionTitle}>Members ({members.length})</Text>}
          {approved && members.length === 0 && <Text style={styles.plain}>No members yet.</Text>}
          {members.map((m) => (
            <View key={m.user_id} style={styles.card}>
              <Text style={styles.cardTitle}>
                {m.name || 'No name'} - {roleLabel(m.role)}
              </Text>
              <Text style={styles.muted}>{m.phone_number || 'No phone number'}</Text>
              {roleChoices(org, m).length > 0 && (
                <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => setRoleFor(roleFor === m.user_id ? null : m.user_id)}
                    style={styles.buttonAlt}
                  >
                    <Text style={styles.buttonAltText}>{roleFor === m.user_id ? 'Cancel' : 'Change role'}</Text>
                  </TouchableOpacity>
                  {roleFor === m.user_id &&
                    roleChoices(org, m).map((r) => (
                      <TouchableOpacity key={r} disabled={busy} onPress={() => changeRole(m.user_id, r)} style={styles.button}>
                        <Text style={styles.buttonText}>Make {r}</Text>
                      </TouchableOpacity>
                    ))}
                </View>
              )}
              {canRemoveMember(org, m) && (
                <View style={styles.row}>
                  <TouchableOpacity disabled={busy} onPress={() => removeMember(m.user_id)} style={styles.buttonAlt}>
                    <Text style={styles.buttonAltText}>{confirmId === m.user_id ? 'Tap again to remove' : 'Remove'}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backButton: { padding: 4 },
  title: { fontSize: 20, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary },
  loader: { marginTop: 40 },
  pad: { padding: 16, gap: 12 },
  plain: { fontSize: 14, color: Colors.textSecondary, padding: 16 },
  muted: { fontSize: 13, color: Colors.textSecondary },
  sectionTitle: { fontSize: 16, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary, marginTop: 8 },
  card: { backgroundColor: Colors.white, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { fontSize: 16, fontFamily: 'PublicSans_700Bold', color: Colors.textPrimary },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  button: { backgroundColor: Colors.accentRed, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
  buttonText: { color: Colors.white, fontSize: 14, fontFamily: 'PublicSans_600SemiBold' },
  buttonAlt: { borderColor: Colors.accentRed, borderWidth: 1, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 18 },
  buttonAltText: { color: Colors.accentRed, fontSize: 14, fontFamily: 'PublicSans_600SemiBold' },
  input: { backgroundColor: Colors.white, borderColor: Colors.borderLight, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  noticeOk: { backgroundColor: '#ECFDF5', borderColor: Colors.success, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeError: { backgroundColor: '#FEF2F2', borderColor: Colors.accentRed, borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 14, color: Colors.textPrimary },
});
