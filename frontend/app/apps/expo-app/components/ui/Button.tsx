import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { fonts, radius, typography } from '../../app/config/theme';
import type { IconComponent } from './types';
import { buttonColors } from './variants';
import type { ButtonVariant } from './variants';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconComponent;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'left',
  disabled = false,
  fullWidth = true,
  accessibilityLabel,
}: ButtonProps) {
  const c = buttonColors(variant);
  const small = size === 'sm';
  const iconEl = Icon ? <Icon size={small ? 16 : 20} color={c.fg} strokeWidth={1.75} /> : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height: small ? 32 : 48,
          paddingHorizontal: small ? 14 : 20,
          backgroundColor: c.bg,
          borderColor: c.border,
          borderWidth: c.border === 'transparent' ? 0 : 1,
          opacity: disabled ? 0.4 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        pressed && styles.pressed,
      ]}
    >
      {iconPosition === 'left' ? iconEl : null}
      <Text style={[small ? typography.caption : typography.label, { color: c.fg, fontFamily: fonts.medium }]}>
        {label}
      </Text>
      {iconPosition === 'right' ? iconEl : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.full,
  },
  pressed: { transform: [{ scale: 0.97 }] },
});
