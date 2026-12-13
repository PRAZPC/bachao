import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { entryColors, entryFonts } from '../../app/config/entryTheme';

export function EntryButton({ title, onPress, variant = 'onboarding', disabled = false }: {
  title: string;
  onPress: () => void;
  variant?: 'onboarding' | 'send-code' | 'verify' | 'identity';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View style={[
          styles.button,
          variant !== 'onboarding' && styles.red,
          variant === 'send-code' && styles.sendCode,
          pressed && styles.pressed,
        ]}>
          <Text style={styles.label}>{title}</Text>
          <View style={styles.icon}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
              d={variant === 'verify' ? 'M5 12l5 5L20 7' : 'M5 12h14M13 6l6 6-6 6'}
              fill="none" stroke={entryColors.ink} strokeWidth={2.4}
            />
            </Svg>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 58,
    borderRadius: 29,
    backgroundColor: entryColors.ink,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 26,
    paddingRight: 8,
    paddingVertical: 7,
    gap: 12,
  },
  red: { backgroundColor: entryColors.red },
  sendCode: { minHeight: 56, borderRadius: 25, paddingRight: 6, paddingVertical: 6 },
  pressed: { transform: [{ scale: 0.97 }] },
  label: { color: entryColors.white, fontFamily: entryFonts.bold, fontSize: 16, flexShrink: 1 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: entryColors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
