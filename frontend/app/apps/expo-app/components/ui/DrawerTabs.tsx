import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authColors, authFonts } from '../../app/config/authTheme';

export const drawerTabHeight = 48;

export type DrawerTabItem<Key extends string> = {
  key: Key;
  label: string;
  closeLabel?: string;
};

export function DrawerTabs<Key extends string>({ items, selected, onSelect, onClose, disabled }: {
  items: readonly DrawerTabItem<Key>[];
  selected: Key;
  onSelect: (tab: Key) => void;
  onClose?: (tab: Key) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.strip} accessibilityRole="tablist">
      <View style={styles.baseline} pointerEvents="none" />
      {items.map(item => {
        const active = selected === item.key;
        const closeLabel = onClose && item.closeLabel;
        return (
          <View key={item.key} style={[styles.tabSlot, !!closeLabel && styles.closableSlot, active && styles.selectedSlot]}>
            <View pointerEvents="none" style={[styles.face, active && styles.selectedFace]} />
            <DrawerTab label={item.label} selected={active} disabled={disabled} onPress={() => onSelect(item.key)} />
            {closeLabel && onClose && (
              <Pressable accessibilityRole="button" accessibilityLabel={closeLabel}
                accessibilityState={{ disabled }} disabled={disabled} onPress={() => onClose(item.key)} style={styles.close}>
                <Feather name="x" size={18} color={authColors.ink} />
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

function DrawerTab({ label, selected, disabled, onPress }: {
  label: string; selected: boolean; disabled?: boolean; onPress: () => void;
}) {
  const color = selected ? authColors.ink : authColors.muted;
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} style={styles.tab}>
      <Text numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexShrink: 0, gap: 4, height: drawerTabHeight },
  baseline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: authColors.line },
  tabSlot: { flex: 1, flexDirection: 'row', minWidth: 0 },
  closableSlot: { minWidth: 104 },
  selectedSlot: { zIndex: 1 },
  face: {
    position: 'absolute', left: 0, right: 0, top: 8, bottom: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14,
    borderWidth: StyleSheet.hairlineWidth, borderColor: authColors.line, backgroundColor: '#EFEDE8',
  },
  selectedFace: { top: 2, bottom: 0, borderBottomWidth: 0, backgroundColor: '#FBFAF7' },
  tab: {
    flex: 1, minWidth: 48, minHeight: drawerTabHeight, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 4,
  },
  label: { fontFamily: authFonts.semibold, fontSize: 14, flexShrink: 1 },
  close: { width: 48, minHeight: drawerTabHeight, justifyContent: 'center', alignItems: 'center' },
});
