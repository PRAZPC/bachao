import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';

export function EmergencyEntryCard({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Report an emergency without signing in" onPress={onPress}>
      <View style={styles.card}>
        <View style={styles.icon}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path d="M12 3 2 20h20L12 3zM12 10v4M12 17v.5" fill="none" stroke={authColors.white} strokeWidth={2.4} />
          </Svg>
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>In an emergency?</Text>
          <Text style={styles.subtitle}>Report now without signing in</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 64, alignItems: 'center', flexDirection: 'row', gap: 12,
    paddingVertical: 10, paddingLeft: 10, paddingRight: 16, borderRadius: 22,
    borderWidth: 1, borderColor: authColors.darkLine, backgroundColor: authColors.darkField,
  },
  icon: {
    width: 42, height: 42, borderRadius: 14, backgroundColor: authColors.red,
    alignItems: 'center', justifyContent: 'center',
  },
  copy: { flexShrink: 1, gap: 4 },
  title: { color: authColors.white, fontFamily: authFonts.bold, fontSize: 14, lineHeight: 21 },
  subtitle: { color: authColors.darkMuted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 17 },
});
