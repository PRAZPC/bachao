import React, { useCallback, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Card, StatusChip } from './ui';
import { API_ENDPOINTS } from '../app/config/api.config';
import { colors, spacing, typography } from '../app/config/theme';
import ApiClient from '../app/services/api/client';
import SOSService from '../app/services/api/sos.service';
import { reporterStep, reporterStepLabel } from '../app/services/reporterLive';

type Receipt = { status: 'received'; reference: string } | { status: 'unconfirmed' };

export default function SmsReceiptPanel({ packet, online, onReceiptChange }: {
  packet: string;
  online: boolean;
  onReceiptChange: (packet: string) => void;
}) {
  const [reference, setReference] = useState('');
  const [statusLabel, setStatusLabel] = useState('');
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    let pending = false;

    async function check() {
      if (!online || pending || !active) return;
      pending = true;
      setChecking(true);
      setFailed(false);
      try {
        const result = await ApiClient.post<Receipt>(
          API_ENDPOINTS.SMS_RECEIPT, { body: packet },
          { timeoutMs: 5000, retries: 0, skipUnauthorizedRedirect: true },
        );
        if (!active) return;
        if (result?.status === 'received' && typeof result.reference === 'string' && result.reference.trim()) {
          setReference(result.reference);
          onReceiptChange(packet);
          const status = await SOSService.getStatus(result.reference);
          if (!active) return;
          if (status && typeof status.status === 'string' && status.status.trim()) {
            setStatusLabel(reporterStepLabel(reporterStep(status)));
          } else {
            setFailed(true);
          }
        } else if (result?.status === 'unconfirmed') {
          setReference('');
          setStatusLabel('');
          onReceiptChange('');
        } else {
          setFailed(true);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        pending = false;
        if (active) setChecking(false);
      }
    }

    setChecking(false);
    void check();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void check();
    });
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    if (web) document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      sub.remove();
      if (web) document.removeEventListener('visibilitychange', onVisible);
    };
  }, [packet, online, onReceiptChange, attempt]));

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
              onPress={() => setAttempt(value => value + 1)} fullWidth />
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
              onPress={() => setAttempt(value => value + 1)} fullWidth />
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
