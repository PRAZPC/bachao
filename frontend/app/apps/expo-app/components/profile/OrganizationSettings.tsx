import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient, { ApiClientError } from '../../app/services/api/client';
import { OrganizationsService, type MyOrganization, type MyOrganizationResult } from '../../app/services/api/organization.service';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { GlassBackdrop } from '../ui/GlassBackdrop';
import { HomeIcon } from '../home/HomeIcon';
import { OrganizationLogo, organizationLogoKey } from './OrganizationLogo';
import { GlassSurface } from '../ui/GlassSurface';
import { RoleStatusAction } from './RoleStatusSheet';
import { organizationProfileKey, organizationAlertAccessKey } from './useRoleApplicationStatus';

export function OrganizationSettings({ organization, session, logo, offline, onOpenStatus }: {
  organization: MyOrganization; session: number; logo?: string | null; offline: boolean; onOpenStatus: () => void;
}) {
  const queryClient = useQueryClient();
  const current = { name: organization.name, zone: organization.zone ?? '', contact_phone: organization.contact_phone ?? '' };
  const [draft, setDraft] = useState<typeof current | null>(null);
  const [logoDraft, setLogoDraft] = useState<string>();
  const [logoNotice, setLogoNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const values = draft ?? current;
  const profileKey = [...organizationProfileKey, session];

  async function save() {
    if (!organization.is_owner || offline || inFlight.current || !draft) return;
    if (!draft.name.trim()) {
      setNotice('Enter a name for your organization.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      const saved = await OrganizationsService.saveDetails(organization.id, draft);
      if (ApiClient.getSessionVersion() !== session) return;
      queryClient.setQueriesData<MyOrganizationResult>({ queryKey: profileKey }, previous => previous && ({
        ...previous,
        accounts: previous.accounts?.map(item => item.id === saved.organization_id ? { ...item, name: saved.name } : item),
        organization: previous.organization?.id === saved.organization_id ? {
          ...previous.organization, name: saved.name, zone: saved.zone, contact_phone: saved.contact_phone,
        } : previous.organization,
      }));
      setDraft(null);
      setNotice('Organization details saved.');
    } catch (error) {
      setNotice(error instanceof ApiClientError && error.statusCode === 403
        ? 'Only the owner can change these details.' : 'Couldn’t save. Check the name and contact phone, then try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function chooseLogo() {
    if (!organization.is_owner || offline || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setLogoNotice('');
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: .65 });
      if (picked.canceled) return;
      const image = picked.assets[0];
      if (!image) return;
      if ((image.fileSize ?? 0) > 512 * 1024) {
        setLogoNotice('Choose a logo smaller than 512 KB.');
      } else {
        setLogoDraft(image.uri);
      }
    } catch {
      setLogoNotice('Couldn’t open photos. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function saveLogo() {
    if (!organization.is_owner || offline || inFlight.current || !logoDraft) return;
    inFlight.current = true;
    setBusy(true);
    setLogoNotice('');
    try {
      const saved = await OrganizationsService.setLogo(organization.id, logoDraft);
      if (ApiClient.getSessionVersion() !== session) return;
      queryClient.setQueryData(organizationLogoKey(session, organization.id), saved);
      setLogoDraft(undefined);
      setLogoNotice('Logo saved.');
    } catch (error) {
      const detail = error instanceof ApiClientError ? error.data?.detail : undefined;
      setLogoNotice(typeof detail === 'string' ? detail : 'Couldn’t save the logo. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <>
    <GlassSurface variant="panel" style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>Details</Text>
      {organization.is_owner ? <>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose organization logo"
          disabled={offline || busy} onPress={() => void chooseLogo()} style={styles.logoRow}>
          <OrganizationLogo name={organization.name} uri={logoDraft ?? logo} size={46} />
          <View style={styles.logoCopy}>
            <Text style={styles.label}>Logo</Text>
            <Text style={styles.detail}>Shown on your organization page</Text>
          </View>
          <HomeIcon name="next" size={15} color={authColors.muted} />
        </Pressable>
        {logoDraft && <>
          <RoleStatusAction label={busy ? 'Saving…' : 'Save logo'} onPress={() => void saveLogo()} disabled={offline || busy} />
          <RoleStatusAction label="Discard logo change" variant="ghost" onPress={() => {
            setLogoDraft(undefined);
            setLogoNotice('');
          }} disabled={busy} />
        </>}
        {!!logoNotice && <Text accessibilityLiveRegion="polite" style={styles.detail}>{logoNotice}</Text>}
        {([['name', 'Name', 200], ['zone', 'Area', 200], ['contact_phone', 'Contact phone', 30]] as const).map(([key, name, maxLength]) => (
          <View key={key} style={styles.field}>
            <Text style={styles.label}>{name}</Text>
            <TextInput accessibilityLabel={name} value={values[key]} maxLength={maxLength} editable={!busy && !offline}
              keyboardType={key === 'contact_phone' ? 'phone-pad' : 'default'}
              onChangeText={value => setDraft(previous => ({ ...(previous ?? values), [key]: value }))}
              style={styles.input} />
          </View>
        ))}
        <RoleStatusAction label={busy ? 'Saving…' : 'Save details'} onPress={() => void save()} disabled={!draft || offline || busy} />
      </> : <Text style={styles.detail}>Only the organization owner can edit its details.</Text>}
    </GlassSurface>
    <GlassSurface variant="panel" style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>Verification</Text>
      <Text style={styles.label}>Registration document</Text>
      <Text style={styles.detail}>Accepted</Text>
      {organization.is_owner && <Pressable accessibilityRole="button" style={styles.link} onPress={onOpenStatus}>
        <Text style={styles.label}>View application and terms</Text>
      </Pressable>}
    </GlassSurface>
    {!!notice && <Text accessibilityLiveRegion="polite" style={styles.detail}>{notice}</Text>}
    {offline && <Text style={styles.detail}>Reconnect to make changes.</Text>}
  </>;
}

export function OrganizationMembership({ organization, session, logo, offline, role, onLeave, onOpenMembers, onConfirmVisible }: {
  organization: MyOrganization; session: number; logo?: string | null; offline: boolean; role: string;
  onLeave: () => void; onOpenMembers: () => void; onConfirmVisible: (visible: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const profileKey = [...organizationProfileKey, session];
  useEffect(() => {
    if (!confirmLeave) return;
    onConfirmVisible(true);
    return () => onConfirmVisible(false);
  }, [confirmLeave, onConfirmVisible]);

  async function leave() {
    if (organization.is_owner || offline || inFlight.current || !confirmLeave) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      await OrganizationsService.leave(organization.id);
      if (ApiClient.getSessionVersion() !== session) return;
      queryClient.setQueriesData<MyOrganizationResult>({ queryKey: profileKey }, previous => previous && ({
        ...previous,
        accounts: previous.accounts?.filter(item => item.id !== organization.id),
        organization: previous.organization?.id === organization.id ? null : previous.organization,
      }));
      void queryClient.invalidateQueries({ queryKey: profileKey });
      void queryClient.invalidateQueries({ queryKey: [...organizationAlertAccessKey, session] });
      onLeave();
    } catch {
      setNotice('Couldn’t leave the organization. Try again.');
      void queryClient.invalidateQueries({ queryKey: profileKey });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <>
    <GlassSurface variant="panel" style={styles.panel}>
      <View style={styles.membershipRow}>
        <Text accessibilityRole="header" style={styles.title}>Membership</Text>
        <Text style={styles.detail}>{role}</Text>
      </View>
      <View style={styles.membershipRow}>
        <View style={styles.logoCopy}>
          <Text style={styles.label}>Leave organization</Text>
          <Text style={styles.detail}>{organization.is_owner
            ? 'The owner can’t leave this organization.' : 'You’ll lose access to its alerts and incidents.'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={organization.is_owner ? 'View members' : 'Leave organization'}
          disabled={!organization.is_owner && offline}
          onPress={organization.is_owner ? onOpenMembers : () => {
            setNotice('');
            setConfirmLeave(true);
          }} style={[styles.membershipAction, organization.is_owner && styles.membershipOwner]}>
          <Text style={[styles.label, !organization.is_owner && styles.leaveLabel]}>{organization.is_owner ? 'Members' : 'Leave'}</Text>
        </Pressable>
      </View>
    </GlassSurface>
    {confirmLeave && <OrganizationLeaveSheet name={organization.name} logo={logo} busy={busy} offline={offline} notice={notice}
      onCancel={() => { setConfirmLeave(false); setNotice(''); }} onLeave={() => void leave()} />}
  </>;
}

function OrganizationLeaveSheet({ name, logo, busy, offline, notice, onCancel, onLeave }: {
  name: string; logo?: string | null; busy: boolean; offline: boolean; notice: string;
  onCancel: () => void; onLeave: () => void;
}) {
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const { dismiss, slide, gesture, closing } = useSheetDismiss(onCancel, reduced, !busy, true);
  return <Modal transparent animationType="none" onRequestClose={dismiss}>
    <GestureHandlerRootView style={styles.confirmScrim}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} disabled={busy} />
      <Animated.View entering={reduced ? undefined : sheetEnter} style={[styles.confirmSheet, slide]}
        accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'}>
        <GlassBackdrop variant="profileSheet" />
        <DismissGrip gesture={gesture} label="Close leave confirmation" onPress={dismiss} />
        <View style={[styles.confirmBody, { paddingBottom: Math.max(20, bottom + 6) }]}>
          <View style={styles.leaveHeading}>
            <OrganizationLogo name={name} uri={logo} size={46} />
            <Text accessibilityRole="header" style={styles.leaveTitle}>Leave {name}?</Text>
          </View>
          <Text style={styles.leaveCopy}>You’ll stop receiving its alerts and lose access to its incidents. A manager can invite you back.</Text>
          <View style={styles.leaveActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Leave organization" disabled={offline || busy}
              onPress={onLeave} style={[styles.leaveButton, styles.leavePrimary, (offline || busy) && styles.disabled]}>
              <Text style={styles.leavePrimaryLabel}>{busy ? 'Leaving…' : 'Leave'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={dismiss} style={styles.leaveButton}>
              <Text style={styles.label}>Stay</Text>
            </Pressable>
          </View>
          {!!notice && <Text accessibilityRole="alert" style={styles.detail}>{notice}</Text>}
        </View>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  confirmScrim: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 10, backgroundColor: '#00000059' },
  confirmSheet: { width: '100%', maxWidth: 520, borderRadius: 34, overflow: 'hidden', backgroundColor: '#F7F7F7E6' },
  confirmBody: { paddingHorizontal: 20, gap: 10 },
  leaveHeading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leaveTitle: { flex: 1, color: authColors.ink, fontFamily: authFonts.heading, fontSize: 23, lineHeight: 28, includeFontPadding: false },
  leaveCopy: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, lineHeight: 21 },
  leaveActions: { gap: 8, marginTop: 15 },
  leaveButton: { minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: authColors.soft },
  leavePrimary: { backgroundColor: authColors.red },
  leavePrimaryLabel: { color: authColors.white, fontFamily: authFonts.bold, fontSize: 14 },
  disabled: { opacity: .55 },
  panel: { borderRadius: 28, padding: 20, gap: 10 },
  title: { fontFamily: authFonts.bold, fontSize: 17, color: authColors.ink },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  detail: { fontFamily: authFonts.body, fontSize: 13, lineHeight: 18, color: authColors.muted },
  link: { minHeight: 44, justifyContent: 'center' },
  logoRow: { minHeight: 82, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12, borderRadius: 20,
    borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFDE' },
  logoCopy: { flex: 1, gap: 5 },
  membershipRow: { flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'space-between' },
  membershipAction: { minHeight: 48, minWidth: 60, paddingHorizontal: 14, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#F9E3D7' },
  membershipOwner: { backgroundColor: authColors.soft },
  leaveLabel: { color: '#882F1C' },
  field: { gap: 5 },
  input: { minHeight: 48, borderRadius: 16, paddingHorizontal: 12, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#FFFFFFB8', fontFamily: authFonts.body, fontSize: 15, color: authColors.ink },
});
