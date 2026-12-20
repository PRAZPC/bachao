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
import { ProfileSheetHeader } from './ProfileSheetHeader';

export type ProfileMode = 'personal' | 'guardian' | 'organization';

export function ProfileSwitcher({ mode, name, photo, guardian, organizations, organizationId, organizationLogo, invitations, offline, reduced, onSelect, onClose, onCreate, onInvitationResponse }: {
  mode: ProfileMode; name: string; photo?: ImageSourcePropType; guardian?: GuardianProfile | null;
  organizations: OrganizationAccount[]; organizationId?: number; organizationLogo?: string | null;
  invitations: OrganizationInvitation[]; offline: boolean; reduced: boolean;
  onSelect: (mode: ProfileMode, organizationId?: number) => void;
  onInvitationResponse: (invitation: OrganizationInvitation, decision: 'accepted' | 'declined') => void;
  onClose: () => void; onCreate?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);
  function row(item: ProfileMode, title: string, detail: string, id?: number) {
    const selected = item === mode && (item !== 'organization' || id === organizationId);
    return <Pressable key={id ?? item} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title + ', ' + detail}
      style={[styles.row, selected && styles.selected]} onPress={() => onSelect(item, id)}>
            {item === 'organization' ? <OrganizationLogo name={title} uri={id === organizationId ? organizationLogo : undefined} size={48} /> :
        photo ? <Image source={photo} fadeDuration={0} style={styles.photo} /> :
          <View style={styles.icon}><HomeIcon name="profile" color={authColors.muted} /></View>}
      <View style={styles.copy}><Text style={styles.label}>{title}</Text><Text style={styles.detail}>{detail}</Text></View>
      {selected && <HomeIcon name="safe" size={20} color="#087263" />}
    </Pressable>;
  }

  return <Modal visible transparent animationType="none" onRequestClose={dismiss}>
    <GestureHandlerRootView style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter}
        accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'}>
        <GlassBackdrop variant="profileSheet" />
        <DismissGrip gesture={gesture} label="Close account switcher" onPress={dismiss} />
        <ProfileSheetHeader title="Switch account" back={false} onPress={dismiss} />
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
            <Text style={styles.plus}>+</Text><Text style={styles.label}>Create an organization</Text>
          </Pressable>}
        </ScrollView>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxHeight: '90%', maxWidth: 520, borderRadius: 34, overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 20 },
  rows: { gap: 8, paddingTop: 8 },
  heading: { fontFamily: authFonts.bold, fontSize: 13, color: authColors.muted, marginLeft: 3, marginTop: 4 },
  row: { minHeight: 68, borderRadius: 26, backgroundColor: '#FFFFFFB8', paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 48, height: 48, borderRadius: 24 },
  icon: { width: 48, height: 48, borderRadius: 20, backgroundColor: '#EDEBFA', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  selected: { backgroundColor: '#FAE3D7' },
  create: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#BBB8B3', backgroundColor: 'transparent' },
  plus: { width: 48, textAlign: 'center', fontFamily: authFonts.heading, fontSize: 23, color: authColors.ink },
  label: { fontFamily: authFonts.bold, fontSize: 15, color: authColors.ink },
  detail: { fontFamily: authFonts.body, fontSize: 12, color: authColors.muted },
});
