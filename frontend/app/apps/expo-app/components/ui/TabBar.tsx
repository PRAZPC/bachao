import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors, fonts, zIndex } from '../../app/config/theme';
import type { IconComponent } from './types';

export type TabItem = {
  key: string;
  label: string;
  icon: IconComponent;
  highlight?: boolean; // the Report tab: red pill behind the icon
};

export type TabBarProps = {
  items: TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  bottomOffset?: number;
};

// Floating glass capsule. Place it as the last child of a full-screen container.
export function TabBar({ items, activeKey, onSelect, bottomOffset = 22 }: TabBarProps) {
  return (
    <View style={[styles.wrap, { bottom: bottomOffset }]} pointerEvents="box-none">
      <BlurView intensity={30} tint="dark" style={styles.capsule}>
        {items.map((it) => {
          const active = it.key === activeKey;
          const Icon = it.icon;
          return (
            <Pressable
              key={it.key}
              accessibilityRole="tab"
              accessibilityLabel={it.label}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(it.key)}
              style={[styles.tab, active && styles.tabActive]}
            >
              <View style={it.highlight ? styles.pill : styles.iconBox}>
                <Icon size={it.highlight ? 18 : 22} color={it.highlight || active ? colors.text : colors.text2} strokeWidth={1.75} />
              </View>
              <Text style={[styles.label, { color: it.highlight || active ? colors.text : colors.text2 }]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, zIndex: zIndex.tab },
  capsule: {
    height: 56,
    borderRadius: 28,
    padding: 6,
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: 'rgba(28,28,30,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tab: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 1 },
  tabActive: { backgroundColor: colors.strong },
  iconBox: { height: 22, alignItems: 'center', justifyContent: 'center' },
  pill: { width: 38, height: 24, borderRadius: 12, backgroundColor: colors.beacon, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.medium, fontSize: 10, lineHeight: 12 },
});
