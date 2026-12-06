import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { colors, fonts } from '../../app/config/theme';
import { IconButton } from './IconButton';

export type AppBarProps = {
  title?: string;
  onBack?: () => void; // when given, a back button shows on the left
  right?: React.ReactNode; // 40 x 40 slot on the right
};

export function AppBar({ title, onBack, right }: AppBarProps) {
  return (
    <View style={styles.bar}>
      <View style={styles.slot}>{onBack ? <IconButton icon={ArrowLeft} onPress={onBack} accessibilityLabel="Back" /> : null}</View>
      <Text style={styles.title} numberOfLines={1}>
        {title ?? ''}
      </Text>
      <View style={[styles.slot, styles.slotRight]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  slot: { width: 40, height: 40 },
  slotRight: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
});
