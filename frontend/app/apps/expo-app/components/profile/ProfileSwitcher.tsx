import { Image, Modal, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { GuardianProfile } from '../../app/services/api/types';
import type { MyOrganization } from '../../app/services/api/organization.service';
import { formatRole } from '../../app/services/profile-display';
import { HomeIcon } from '../home/HomeIcon';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { GlassBackdrop } from '../ui/GlassBackdrop';
import { OrganizationLogo } from './OrganizationLogo';
import { ProfileSheetHeader } from './ProfileSheetHeader';

export type ProfileMode = 'personal' | 'guardian' | 'organization';

export function ProfileSwitcher({ mode, name, photo, guardian, organization, organizationLogo, reduced, onSelect, onClose, onCreate }: {
  mode: ProfileMode; name: string; photo?: ImageSourcePropType; guardian?: GuardianProfile | null;
  organization?: MyOrganization | null; organizationLogo?: string | null; reduced: boolean; onSelect: (mode: ProfileMode) => void;
  onClose: () => void; onCreate?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);
  function row(item: ProfileMode, title: string, detail: string) {
    const selected = item === mode;
    return <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={title + ', ' + detail}
      style={[styles.row, selected && styles.selected]} onPress={() => onSelect(item)}>
            {item === 'organization' ? <OrganizationLogo name={title} uri={organizationLogo} size={48} /> :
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
        <View style={styles.rows}>
          <Text style={styles.heading}>Personal</Text>
          {row('personal', name, 'Citizen')}
          {guardian && row('guardian', 'Guardian', guardian.is_available ? 'On duty' : 'Off duty')}
          {(organization || onCreate) && <Text style={styles.heading}>Organizations</Text>}
          {organization && row('organization', organization.name,
            organization.stage === 'approved' ? organization.is_owner ? 'Owner' : 'Member' : formatRole(organization.stage))}
          {onCreate && <Pressable accessibilityRole="button" style={[styles.row, styles.create]} onPress={onCreate}>
            <Text style={styles.plus}>+</Text><Text style={styles.label}>Create an organization</Text>
          </Pressable>}
        </View>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, borderRadius: 34, overflow: 'hidden', paddingHorizontal: 20, paddingBottom: 20 },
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
