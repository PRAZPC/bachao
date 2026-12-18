import { Pressable, StyleSheet, Text, View } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';

export type HomePanel = 'emergency' | 'alerts';

export function HomePanelTabs({ selected, emergencyLabel = 'Emergency', onSelect }: {
  selected: HomePanel;
  emergencyLabel?: string;
  onSelect: (panel: HomePanel) => void;
}) {
  return (
    <View style={styles.tabs}>
      <Tab panel="emergency" label={emergencyLabel} selected={selected} onSelect={onSelect} />
      <Tab panel="alerts" label="Alerts" selected={selected} onSelect={onSelect} />
    </View>
  );
}

function Tab({ panel, label, selected, onSelect }: {
  panel: HomePanel;
  label: string;
  selected: HomePanel;
  onSelect: (panel: HomePanel) => void;
}) {
  const active = panel === selected;
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={panel === 'emergency' ? 'Emergency' : 'Alerts'}
      accessibilityState={{ selected: active }} onPress={() => onSelect(panel)}
      style={[styles.tab, active && styles.active]}>
      <Text numberOfLines={1} style={[styles.label, active && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 4 },
  tab: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 17, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 4, backgroundColor: '#FFFFFF9E' },
  active: { backgroundColor: '#FFF1EB' },
  label: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 14 },
  activeLabel: { color: authColors.red },
});
