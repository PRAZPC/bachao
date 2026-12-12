import { type RefObject, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';

export const CODE_LENGTH = 6;

export function VerificationDigits({ values, onChange, inputs, editable, rejected }: {
  values: string[];
  onChange: (digits: string[]) => void;
  inputs: RefObject<(TextInput | null)[]>;
  editable: boolean;
  rejected: boolean;
}) {
  const [focused, setFocused] = useState(-1);

  function update(text: string, index: number) {
    const digits = text.replace(/\D/g, '');
    if (text && !digits) return;
    const next = [...values];
    const start = digits.length === CODE_LENGTH ? 0 : index;
    const inserted = digits.slice(0, CODE_LENGTH - start);
    if (!inserted) {
      next[index] = '';
    } else {
      Array.from(inserted).forEach((digit, offset) => { next[start + offset] = digit; });
    }
    onChange(next);

    if (inserted) inputs.current?.[Math.min(start + inserted.length, CODE_LENGTH - 1)]?.focus();
  }

  return (
    <View style={styles.row}>
      {values.map((digit, index) => (
        <TextInput
          key={index}
          ref={(input) => { if (inputs.current) inputs.current[index] = input; }}
          accessibilityLabel={`Digit ${index + 1} of ${CODE_LENGTH}`}
          style={[styles.cell, (focused === index || rejected) && styles.highlight]}
          value={digit}
          onChangeText={(value) => update(value, index)}
          onKeyPress={({ nativeEvent }) => {
            if (nativeEvent.key === 'Backspace' && !digit && index > 0) inputs.current?.[index - 1]?.focus();
          }}
          onFocus={() => setFocused(index)}
          onBlur={() => setFocused((current) => current === index ? -1 : current)}
          keyboardType="number-pad"
          autoComplete={index === 0 ? 'sms-otp' : undefined}
          maxLength={CODE_LENGTH}
          selectTextOnFocus
          editable={editable}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  cell: {
    flex: 1, minWidth: 0, maxWidth: 48, height: 60, borderRadius: 16,
    color: authColors.ink, backgroundColor: authColors.white, borderColor: authColors.line,
    borderWidth: 1, fontFamily: authFonts.digits, fontSize: 24,
    textAlign: 'center', paddingHorizontal: 0, paddingVertical: 0,
  },
  highlight: { borderColor: authColors.red },
});
