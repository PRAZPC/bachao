import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../app/config/theme';

// Brand motif: two rings and a dot.
export function BeaconMark({ size = 28, color = colors.text }: { size?: number; color?: string }) {
  const ring = { borderWidth: 1.5, borderColor: color, borderRadius: size / 2 };
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[StyleSheet.absoluteFill, ring]} />
      <View style={[{ position: 'absolute', top: size * 0.22, left: size * 0.22, right: size * 0.22, bottom: size * 0.22 }, ring]} />
      <View
        style={{
          position: 'absolute',
          top: size * 0.44,
          left: size * 0.44,
          right: size * 0.44,
          bottom: size * 0.44,
          backgroundColor: color,
          borderRadius: size / 2,
        }}
      />
    </View>
  );
}
