import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import SmsReceiptPanel from './SmsReceiptPanel';
import { colors, spacing, typography } from '../app/config/theme';
import { readSmsHandoff } from '../app/services/smsHandoffStorage';

// The handoff screen uses this callback to hide its send controls.
// Home has no send controls and the panel renders its own receipt state.
const onReceiptChange = () => {};

export default function RecoveredSmsReceipt({ online }: { online: boolean }) {
  const [packet, setPacket] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let focused = true;
    void readSmsHandoff().then(saved => {
      if (focused) setPacket(saved);
    });
    return () => {
      focused = false;
      setPacket(null);
    };
  }, []));

  if (!packet) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ ...typography.headline, color: colors.text }}>
        Latest SMS report
      </Text>
      <SmsReceiptPanel key={packet} packet={packet} online={online}
        onReceiptChange={onReceiptChange} />
    </View>
  );
}
