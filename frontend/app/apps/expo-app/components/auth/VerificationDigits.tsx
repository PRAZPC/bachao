import { type RefObject, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';

export const CODE_LENGTH = 6;

export function VerificationDigits({ value, onChange, input, editable, rejected }: {
  value: string;
  onChange: (code: string) => void;
  input: RefObject<TextInput | null>;
  editable: boolean;
  rejected: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const activeCell = focused ? Math.min(value.length, CODE_LENGTH - 1) : -1;

  return (
    <View>
      <View style={styles.row} pointerEvents="none"
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <View key={index} style={[styles.cell, (activeCell === index || rejected) && styles.highlight]}>
            <Text style={styles.digit}>{value[index]}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={input}
        accessibilityLabel="Verification code"
        accessibilityHint="Enter the six-digit code"
        style={styles.input}
        value={value}
        onChangeText={text => onChange(text.replace(/\D/g, '').slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        caretHidden
        editable={editable}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  cell: {
    flex: 1, minWidth: 0, maxWidth: 48, height: 60, borderRadius: 16,
    backgroundColor: authColors.white, borderColor: authColors.line, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  digit: { color: authColors.ink, fontFamily: authFonts.digits, fontSize: 24 },
  input: {
    ...StyleSheet.absoluteFill,
    color: 'transparent', backgroundColor: 'transparent',
    // The active cell already draws the keyboard focus indicator.
    borderWidth: 0, outlineColor: 'transparent', outlineStyle: 'solid', outlineWidth: 0, padding: 0, fontSize: 24,
  },
  highlight: { borderColor: authColors.red },
});
