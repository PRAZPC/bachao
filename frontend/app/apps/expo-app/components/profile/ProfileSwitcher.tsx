import { Check, Plus, ShieldCheck } from 'lucide-react-native';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { GuardianProfile } from '../../app/services/api/types';
import type { OrganizationAccount, OrganizationInvitation } from '../../app/services/api/organization.service';
import { HomeIcon } from '../home/HomeIcon';
import { formatRole } from '../../app/services/profile-display';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { GlassBackdrop } from '../ui/GlassBackdrop';
import { OrganizationInvitations } from './OrganizationInvitations';
import { OrganizationLogo } from './OrganizationLogo';

export type ProfileMode = 'personal' | 'guardian' | 'organization';

export function ProfileSwitcher({ mode, name, photo, guardian, guardianArea, organizations, organizationId, organizationLogo, invitations, offline, reduced, onSelect, onClose, onCreate, onInvitationResponse }: {
  mode: ProfileMode; name: string; photo?: ImageSourcePropType; guardian?: GuardianProfile | null;
  guardianArea?: string; organizations: OrganizationAccount[]; organizationId?: number; organizationLogo?: string | null;
  invitations: OrganizationInvitation[]; offline: boolean; reduced: boolean;
  onSelect: (mode: ProfileMode, organizationId?: number) => void;
  onInvitationResponse: (invitation: OrganizationInvitation, decision: 'accepted' | 'declined') => void;
  onClose: () => void; onCreate?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);
  function row(item: ProfileMode, title: string, detail: string, id?: number) {
    const location = item === 'guardian' ? (guardian?.zone?.trim() || guardianArea) : undefined;
    const selected = item === mode && (item !== 'organization' || id === organizationId);
    return <Pressable key={id ?? item} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title + ', ' + detail}
      style={[styles.row, selected && styles.selected]} onPress={() => onSelect(item, id)}>
            {item === 'organization' ? <OrganizationLogo name={title} uri={id === organizationId ? organizationLogo : undefined} size={48} /> :
        <View style={styles.avatar}>
          {photo ? <Image source={photo} fadeDuration={0} style={styles.photo} /> :
            <View style={styles.icon}><HomeIcon name="profile" color={authColors.muted} /></View>}
          {item === 'guardian' && <View style={styles.guardianBadge}><ShieldCheck color="#fff" size={11} /></View>}
        </View>}
      <View style={styles.copy}><Text style={styles.label}>{title}</Text>
        <Text style={styles.detail} numberOfLines={2}>{location ? detail + ' · ' + location : detail}</Text>
      </View>
      {selected && <View style={styles.check}><Check color="#087263" size={13} strokeWidth={2.5} /></View>}
    </Pressable>;
  }

  return <Modal visible transparent animationType="none" onRequestClose={dismiss}>
    <GestureHandlerRootView style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter}
        accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'}>
        <GlassBackdrop variant="profileSheet" />
        <DismissGrip gesture={gesture} label="Close account switcher" onPress={dismiss} />
        <Text accessibilityRole="header" style={styles.title}>Switch account</Text>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.rows}>
          <Text style={styles.heading}>Personal</Text>
          {row('personal', name, 'Citizen')}
          {guardian && row('guardian', 'Guardian', guardian.is_available ? 'On duty' : 'Off duty')}
          <OrganizationInvitations invitations={invitations} offline={offline} onResponse={onInvitationResponse} />
          {(organizations.length > 0 || onCreate) && <Text style={styles.heading}>Organizations</Text>}
          {organizations.map(organization => row('organization', organization.name,
            organization.stage === 'approved' ? organization.is_owner ? 'Owner' : formatRole(organization.member_role ?? 'member') :
              organization.stage === 'rejected' ? 'Declined' : 'Under review',
            organization.id))}
          {onCreate && <Pressable accessibilityRole="button" accessibilityLabel="Create an organization" style={[styles.row, styles.create]} onPress={onCreate}>
            <View style={styles.plus}><Plus size={17} color={authColors.ink} /></View><Text style={styles.label}>Create an organization</Text>
          </Pressable>}
        </ScrollView>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxHeight: '90%', maxWidth: 520, backgroundColor: '#F6F6F6E3', borderRadius: 34, overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 20 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 23, lineHeight: 29, includeFontPadding: false },
  rows: { gap: 8, paddingTop: 10 },
  heading: { fontFamily: authFonts.bold, fontSize: 13, color: authColors.muted, marginLeft: 3, marginTop: 4 },
  row: { minHeight: 68, borderRadius: 26, backgroundColor: '#FFFFFFB8', paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48 },
  guardianBadge: { position: 'absolute', right: -2, bottom: -2, width: 19, height: 19, borderRadius: 10,
    backgroundColor: '#087263', borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  check: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#087263',
    alignItems: 'center', justifyContent: 'center', marginRight: 5 },
  photo: { width: 48, height: 48, borderRadius: 24 },
  icon: { width: 48, height: 48, borderRadius: 20, backgroundColor: '#EDEBFA', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  selected: { backgroundColor: '#FAE3D7' },
  create: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#BBB8B3', backgroundColor: 'transparent' },
  plus: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderStyle: 'dashed',
    borderColor: '#C6C4BF', alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: authFonts.bold, fontSize: 15, color: authColors.ink },
  detail: { fontFamily: authFonts.body, fontSize: 12, color: authColors.muted },
});
