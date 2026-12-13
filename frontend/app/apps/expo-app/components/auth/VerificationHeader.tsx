import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';

export function VerificationHeader({ onBack, disabled = false, title = 'Verify', step = 2 }: {
  onBack: () => void;
  disabled?: boolean;
  title?: string;
  step?: 2 | 3;
}) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} disabled={disabled} style={styles.back}>
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path d="M15 5l-7 7 7 7" fill="none" stroke={authColors.ink} strokeWidth={2} />
        </Svg>
      </Pressable>
      <Text style={[styles.heading, step === 3 && styles.identityHeading]}>{title}</Text>
      <View style={styles.steps} accessible accessibilityLabel={`Step ${step} of 4`}>
        {[0, 1, 2, 3].map((index) => <View key={index} style={[styles.dot, index === step - 1 && styles.current]} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  back: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center',
  },
  heading: {
    flex: 1, textAlign: 'center', color: authColors.ink, fontFamily: authFonts.verifyHeader,
    fontSize: 18, lineHeight: 18.9, letterSpacing: -0.36,
  },
  identityHeading: { fontFamily: authFonts.heading },
  steps: { width: 40, flexDirection: 'row', gap: 4, justifyContent: 'flex-end' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: authColors.ink, opacity: 0.14 },
  current: { opacity: 0.65 },
});
