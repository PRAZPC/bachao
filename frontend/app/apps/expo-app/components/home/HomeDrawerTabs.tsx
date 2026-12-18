import { Pressable, StyleSheet, Text, View } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { Feather } from '@expo/vector-icons';

export type HomeDrawerTab = 'emergency' | 'alerts';
export const homeDrawerTabHeight = 48;

export function HomeDrawerTabs({ selected, onSelect, onClose }: {
  selected: HomeDrawerTab;
  onSelect: (tab: HomeDrawerTab) => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.strip} accessibilityRole="tablist">
      <DrawerTab label="Emergency" selected={selected === 'emergency'} onPress={() => onSelect('emergency')} />
      <View style={[styles.alertsTab, selected === 'alerts' && styles.selected]}>
        <DrawerTab label="Alerts" selected={selected === 'alerts'} attached onPress={() => onSelect('alerts')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Close Alerts"
          onPress={onClose} style={styles.close}>
          <Feather name="x" size={18} color={authColors.ink} />
        </Pressable>
      </View>
    </View>
  );
}

function DrawerTab({ label, selected, attached = false, onPress }: { label: string; selected: boolean; attached?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress}
      style={[styles.tab, selected && styles.selected, attached && styles.attached]}>
      <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexShrink: 0, gap: 4, minHeight: homeDrawerTabHeight,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: authColors.line },
  alertsTab: { flex: 1, minWidth: 0, flexDirection: 'row', borderTopLeftRadius: 16,
    borderTopRightRadius: 16, backgroundColor: '#EFEDE8' },
  tab: { flex: 1, minWidth: 48, minHeight: homeDrawerTabHeight, justifyContent: 'center',
    alignItems: 'center', paddingHorizontal: 4, borderTopLeftRadius: 16, borderTopRightRadius: 16,
    backgroundColor: '#EFEDE8' },
  attached: { backgroundColor: 'transparent' },
  selected: { backgroundColor: '#FFFFFFCC' },
  label: { color: authColors.muted, fontFamily: authFonts.semibold, fontSize: 14 },
  selectedLabel: { color: authColors.ink },
  close: { width: 48, minHeight: homeDrawerTabHeight, justifyContent: 'center', alignItems: 'center' },
});
