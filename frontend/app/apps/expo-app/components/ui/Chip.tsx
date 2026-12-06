import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { fonts, radius } from '../../app/config/theme';
import type { IconComponent } from './types';
import { chipColors } from './variants';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconComponent;
  size?: 'md' | 'sm';
};

export function Chip({ label, selected = false, onPress, icon: Icon, size = 'md' }: ChipProps) {
  const c = chipColors(selected);
  const small = size === 'sm';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.base,
        { height: small ? 30 : 36, paddingHorizontal: small ? 12 : 14, backgroundColor: c.bg, borderColor: c.border },
      ]}
    >
      {Icon ? <Icon size={small ? 14 : 16} color={c.fg} strokeWidth={1.75} /> : null}
      <Text style={{ color: c.fg, fontFamily: fonts.medium, fontSize: small ? 12 : 13, lineHeight: 16 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
});
