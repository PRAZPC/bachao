import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fonts, radius } from '../../app/config/theme';
import type { IconComponent } from './types';
import { toneColors } from './variants';
import type { Tone } from './variants';

export type StatusChipProps = {
  label: string;
  tone?: Tone;
  icon?: IconComponent;
};

export function StatusChip({ label, tone = 'neutral', icon: Icon }: StatusChipProps) {
  const c = toneColors(tone);
  return (
    <View style={[styles.base, { backgroundColor: c.bg }]}>
      {Icon ? <Icon size={12} color={c.fg} strokeWidth={1.75} /> : null}
      <Text style={{ color: c.fg, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
  },
});
