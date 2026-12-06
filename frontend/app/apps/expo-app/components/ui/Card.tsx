import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { colors, radius } from '../../app/config/theme';

export type CardProps = {
  children: React.ReactNode;
  flush?: boolean; // no vertical padding, for lists of rows
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, flush = false, onPress, style }: CardProps) {
  const base = [styles.card, flush ? styles.flush : styles.padded, style];
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && styles.pressed]}>
        {children}
      </Pressable>
    );
  }
  return <View style={base}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface1,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
  },
  padded: { padding: 16 },
  flush: { paddingHorizontal: 16, paddingVertical: 0 },
  pressed: { backgroundColor: colors.surface2 },
});
