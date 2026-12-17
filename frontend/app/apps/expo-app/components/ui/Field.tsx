import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { colors, fonts, radius } from '../../app/config/theme';

export type FieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label?: string;
  appearance?: 'dark' | 'paper';
  error?: string;
  left?: React.ReactNode; // e.g. a country code
};

export function Field({ label, appearance = 'dark', error, left, onFocus, onBlur, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const paper = appearance === 'paper';
  const errorBorder = paper ? authColors.error : colors.beaconText;
  const focusBorder = paper ? authColors.ink : colors.info;
  const idleBorder = paper ? authColors.line : colors.border;
  const borderColor = error ? errorBorder : focused ? focusBorder : idleBorder;
  return (
    <View>
      {label ? <Text style={[styles.label, paper && styles.paperLabel]}>{label}</Text> : null}
      <View style={[styles.box, paper ? styles.paperBox : styles.darkBox, { borderColor }]}>
        {left}
        <TextInput
          {...input}
          accessibilityLabel={input.accessibilityLabel ?? label}
          placeholderTextColor={paper ? authColors.muted : colors.text3}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, paper && styles.paperInput]}
        />
      </View>
      {error ? <Text style={[styles.error, paper && styles.paperError]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.text2, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, marginBottom: 6 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surface2,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.medium, fontSize: 14, paddingVertical: 0 },
  paperLabel: { color: '#49494F', fontFamily: authFonts.bold, fontSize: 14, lineHeight: 20 },
  darkBox: { height: 48 },
  paperBox: { minHeight: 54, borderRadius: 16, backgroundColor: authColors.paper },
  paperInput: { minHeight: 48, color: authColors.ink, fontFamily: authFonts.body, fontSize: 15 },
  paperError: { color: authColors.error, fontFamily: authFonts.body },
  error: { color: colors.beaconText, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, marginTop: 6 },
});
