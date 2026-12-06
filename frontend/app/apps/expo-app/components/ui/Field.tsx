import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { colors, fonts, radius } from '../../app/config/theme';

export type FieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label?: string;
  error?: string;
  left?: React.ReactNode; // e.g. a country code
};

export function Field({ label, error, left, onFocus, onBlur, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.beaconText : focused ? colors.info : colors.border;
  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.box, { borderColor }]}>
        {left}
        <TextInput
          {...input}
          accessibilityLabel={input.accessibilityLabel ?? label}
          placeholderTextColor={colors.text3}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={styles.input}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.text2, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, marginBottom: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface2,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 14, paddingVertical: 0 },
  error: { color: colors.beaconText, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, marginTop: 6 },
});
