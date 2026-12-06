import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius } from '../../app/config/theme';
import { ChevronRight } from 'lucide-react-native';
import type { IconComponent } from './types';

export type RowProps = {
  title: string;
  subtitle?: string;
  icon?: IconComponent;
  right?: React.ReactNode;
  onPress?: () => void;
  divider?: boolean; // thin line above, used for every row but the first
};

export function Row({ title, subtitle, icon: Icon, right, onPress, divider = false }: RowProps) {
  const content = (
    <>
      {divider ? <View style={[styles.divider, { left: Icon ? 52 : 0 }]} /> : null}
      {Icon ? (
        <View style={styles.tile}>
          <Icon size={20} color={colors.text} strokeWidth={1.75} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={16} color={colors.text3} strokeWidth={1.75} /> : null)}
    </>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        {content}
      </Pressable>
    );
  }
  return <View style={styles.row}>{content}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, position: 'relative' },
  pressed: { backgroundColor: colors.pressed },
  divider: { position: 'absolute', top: 0, right: 0, height: 1, backgroundColor: colors.borderSubtle },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  subtitle: { color: colors.text2, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
});
