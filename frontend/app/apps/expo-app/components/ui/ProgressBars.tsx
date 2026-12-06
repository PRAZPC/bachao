import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../app/config/theme';

// Thin step bars shown above a form title: `step` bars are filled out of `total`.
export function ProgressBars({ step, total = 3 }: { step: number; total?: number }) {
  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={`Step ${step} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.bar, i < step && styles.on]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.strong },
  on: { backgroundColor: colors.text },
});
