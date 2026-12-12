import { StyleSheet, Text, View } from 'react-native';

import { entryColors, entryFonts } from '../../app/config/entryTheme';

export function EnglishLanguageIndicator() {
  return (
    <View style={styles.languages} accessible accessibilityLabel="Language: English">
      <Text style={[styles.language, styles.selected]}>EN</Text>
      <Text style={styles.language} accessibilityElementsHidden importantForAccessibility="no">ने</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  languages: {
    backgroundColor: entryColors.soft, minHeight: 34, borderRadius: 17, borderWidth: 1,
    borderColor: entryColors.line, padding: 3, flexDirection: 'row', alignItems: 'center',
  },
  language: {
    minWidth: 40, borderRadius: 13, textAlign: 'center', color: entryColors.muted,
    fontFamily: entryFonts.bold, fontSize: 12, lineHeight: 26,
  },
  selected: { backgroundColor: entryColors.white, color: entryColors.ink },
});
