import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';

export function RegistrationResumePrompt({ onResume, onStartOver }: {
  onResume: () => void;
  onStartOver: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.frame, { paddingBottom: Math.max(14, insets.bottom) }]}>
      <View style={styles.sheet}>
        <View style={styles.grip} />
        <Text accessibilityRole="header" style={styles.title}>Pick up where you left off</Text>
        <Text style={styles.copy}>Verify the same number to restore your saved details. You can choose any photos that are missing.</Text>
        <Pressable accessibilityRole="button" onPress={onResume} style={[styles.button, styles.primary]}>
          <Text style={[styles.label, styles.primaryLabel]}>Verify again</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onStartOver} style={styles.button}>
          <Text style={styles.label}>Start over</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: authColors.paper, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10 },
  sheet: { width: '100%', maxWidth: 520, borderRadius: 32, padding: 22, gap: 10, backgroundColor: '#FFFFFF' },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 4, backgroundColor: '#00000026', marginBottom: 5 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 24 },
  copy: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14, lineHeight: 21, marginBottom: 4 },
  button: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1111130F' },
  primary: { backgroundColor: authColors.ink },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  primaryLabel: { color: '#FFFFFF' },
});
