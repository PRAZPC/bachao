import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../../app/config/theme';
import type { IconComponent } from './types';

export type IconButtonProps = {
  icon: IconComponent;
  onPress?: () => void;
  accessibilityLabel: string; // required: an icon alone says nothing to a screen reader
  size?: number;
  glass?: boolean; // thin light border, for use over a map
  badge?: number; // shows a small red count when above 0
  tint?: string;
};

export function IconButton({ icon: Icon, onPress, accessibilityLabel, size = 40, glass = false, badge = 0, tint }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        glass && styles.glass,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={20} color={tint ?? colors.text} strokeWidth={1.75} />
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : String(badge)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  glass: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  pressed: { transform: [{ scale: 0.97 }] },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.beacon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.text, fontSize: 11, lineHeight: 14, fontFamily: fonts.medium },
});
