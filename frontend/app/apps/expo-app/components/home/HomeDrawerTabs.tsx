import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authColors, authFonts } from '../../app/config/authTheme';

export type HomeDrawerTab = 'emergency' | 'alerts';
export const homeDrawerTabHeight = 48;

export function HomeDrawerTabs({ selected, onSelect, onClose }: {
  selected: HomeDrawerTab;
  onSelect: (tab: HomeDrawerTab) => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.strip} accessibilityRole="tablist">
      <View style={styles.baseline} pointerEvents="none" />
      <View style={[styles.tabSlot, selected === 'emergency' && styles.selectedSlot]}>
        <View pointerEvents="none" style={[styles.face, selected === 'emergency' && styles.selectedFace]} />
        <DrawerTab label="Emergency" icon="alert-circle" selected={selected === 'emergency'} onPress={() => onSelect('emergency')} />
      </View>
      <View style={[styles.tabSlot, selected === 'alerts' && styles.selectedSlot]}>
        <View pointerEvents="none" style={[styles.face, selected === 'alerts' && styles.selectedFace]} />
        <DrawerTab label="Alerts" icon="bell" selected={selected === 'alerts'} onPress={() => onSelect('alerts')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Close Alerts"
          onPress={onClose} style={styles.close}>
          <Feather name="x" size={18} color={authColors.ink} />
        </Pressable>
      </View>
    </View>
  );
}

function DrawerTab({ label, icon, selected, onPress }: {
  label: string; icon: 'alert-circle' | 'bell'; selected: boolean; onPress: () => void;
}) {
  const color = selected ? authColors.ink : authColors.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }}
      onPress={onPress} style={styles.tab}>
      <Feather name={icon} size={16} color={color} />
      <Text numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexShrink: 0, gap: 4, height: homeDrawerTabHeight },
  baseline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: authColors.line },
  tabSlot: { flex: 1, flexDirection: 'row', minWidth: 0 },
  selectedSlot: { zIndex: 1 },
  face: {
    position: 'absolute', left: 0, right: 0, top: 8, bottom: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: authColors.line, backgroundColor: '#EFEDE8',
  },
  selectedFace: { top: 2, bottom: 0, borderBottomWidth: 0, backgroundColor: '#FBFAF7' },
  tab: {
    flex: 1, minWidth: 48, minHeight: homeDrawerTabHeight, flexDirection: 'row', gap: 6, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 4,
  },
  label: { fontFamily: authFonts.semibold, fontSize: 14, flexShrink: 1 },
  close: { width: 48, minHeight: homeDrawerTabHeight, justifyContent: 'center', alignItems: 'center' },
});
