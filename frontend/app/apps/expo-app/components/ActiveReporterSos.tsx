import { useCallback, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import ApiClient from '../app/services/api/client';
import { SOSService, type ActiveReporterReport } from '../app/services/api/sos.service';
import type { SOSStatusResponse } from '../app/services/api/types';
import { authColors, authFonts } from '../app/config/authTheme';
import { ReportSheet } from './reporting/ReportSheet';
import { Button } from './ui';

type Props = {
  bottom: number;
  online: boolean;
  requested: string;
  onFound: (report: ActiveReporterReport, status: SOSStatusResponse) => void;
  onClose: () => void;
};

export default function ActiveReporterSos(props: Props) {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion,
    ApiClient.getSessionVersion);
  return <ReportLookup key={JSON.stringify([session, props.requested])} {...props} session={session} />;
}

function ReportLookup({ bottom, online, requested, onFound, onClose, session }: Props & { session: number }) {
  const [result, setResult] = useState<'loading' | 'empty' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    setResult('loading');
    if (!requested) {
      setResult('empty');
      return;
    }
    if (!online) return;

    let focused = true;
    const current = () => focused && session === ApiClient.getSessionVersion();
    async function lookup() {
      try {
        const report = await SOSService.getActiveReport();
        if (!current()) return;
        if (!report || report.reference !== requested) {
          setResult('empty');
          return;
        }
        const status = await SOSService.getStatus(report.reference);
        if (!current()) return;
        if (status.reference === report.reference) onFound(report, status);
        else setResult('error');
      } catch {
        if (current()) setResult('error');
      }
    }
    void lookup();
    return () => { focused = false; };
  }, [online, requested, onFound, session, attempt]));

  return (
    <ReportSheet bottom={bottom} onGripPress={onClose} gripLabel="Close report link">
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Track your report</Text>
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {result === 'empty' ? 'This report is no longer available to resume.' :
            !online ? 'Reconnect to check your report.' :
            result === 'error' ? 'Could not load tracking.' : 'Checking your active report…'}
        </Text>
        {online && result === 'error' &&
          <Button label="Try again" onPress={() => setAttempt(value => value + 1)} fullWidth />}
        <Button label="Back to Home" variant="secondary" onPress={onClose} fullWidth />
      </View>
    </ReportSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10, paddingBottom: 6 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 22 },
  body: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14 },
});
