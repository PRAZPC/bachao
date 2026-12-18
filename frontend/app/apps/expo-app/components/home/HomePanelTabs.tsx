import { Pressable, StyleSheet, Text, View } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeGlass } from './HomeGlass';
import { HomeIcon } from './HomeIcon';

export type HomePanel = 'emergency' | 'alerts';

export const homePanelTabSpace = 64;

export function HomePanelTabs({ selected, bottom, onSelect }: {
  selected: HomePanel;
  bottom: number;
  onSelect: (panel: HomePanel) => void;
}) {
  return (
    <View pointerEvents="box-none" style={[styles.anchor, { bottom }]}>
      <HomeGlass style={styles.tabs}>
        <Tab panel="emergency" label="Emergency" icon="home" selected={selected} onSelect={onSelect} />
        <Tab panel="alerts" label="Alerts" icon="alerts" selected={selected} onSelect={onSelect} />
      </HomeGlass>
    </View>
  );
}

function Tab({ panel, label, icon, selected, onSelect }: {
  panel: HomePanel;
  label: string;
  icon: 'home' | 'alerts';
  selected: HomePanel;
  onSelect: (panel: HomePanel) => void;
}) {
  const active = panel === selected;
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }}
      onPress={() => onSelect(panel)} style={[styles.tab, active && styles.active]}>
      <HomeIcon name={icon} size={18} color={active ? authColors.red : authColors.ink} />
      <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', left: 10, right: 10, alignItems: 'center', zIndex: 21 },
  tabs: { width: '100%', maxWidth: 520, borderRadius: 24, padding: 4, flexDirection: 'row', gap: 6 },
  tab: { flex: 1, minHeight: 48, borderRadius: 20, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, paddingHorizontal: 6, paddingVertical: 8 },
  active: { backgroundColor: '#FFF1EB' },
  label: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 15 },
  activeLabel: { color: authColors.red },
});
