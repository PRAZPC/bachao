import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, StatusChip } from './ui';
import { colors, spacing, typography } from '../app/config/theme';
import { useSmsReceipt } from '../app/hooks/useSmsReceipt';

export default function SmsReceiptPanel({ packet, online, onReceiptChange }: {
  packet: string;
  online: boolean;
  onReceiptChange: (packet: string) => void;
}) {
  const { reference, statusLabel, checking, failed, checkAgain } = useSmsReceipt({ packet, online, onReceiptChange });

  return (
    <Card>
      <View style={styles.content}>
        <StatusChip label={reference ? 'Received by Bachao' : 'Delivery unconfirmed'} tone={reference ? 'ok' : 'warn'} />
        {reference ? (
          <>
            <Text selectable style={styles.body}>Report reference: {reference}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {!online ? 'Offline. Reconnect to update this report.' :
                checking ? 'Checking report status…' :
                failed ? 'Could not refresh the report status.' :
                statusLabel || 'Waiting for report status.'}
            </Text>
            <Button label="Refresh status" variant="secondary" disabled={!online || checking}
              onPress={checkAgain} fullWidth />
          </>
        ) : (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {!online ? 'We’ll check when your connection returns.' :
                checking ? 'Checking for your report…' :
                failed ? 'Could not check the receipt. Try again when connected.' :
                'No matching receipt yet. If you sent the text, you can check again.'}
            </Text>
            <Button label="Check again" variant="secondary" disabled={!online || checking}
              onPress={checkAgain} fullWidth />
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  body: { ...typography.body, color: colors.text2 },
});
