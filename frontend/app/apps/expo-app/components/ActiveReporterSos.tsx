import React, { useCallback, useState, useSyncExternalStore } from 'react';
import { SafeAreaView, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import ApiClient from '../app/services/api/client';
import { SOSService, type ActiveReporterReport } from '../app/services/api/sos.service';
import type { SOSStatusResponse } from '../app/services/api/types';
import { EMERGENCY_TYPES } from '../app/data/emergencyData';
import { getIncidentType } from '../app/utils/smsEncoder';
import ReporterTracking from './ReporterTracking';
import { smsStyles } from './reportScreenStyles';
import { AppBar, Button, Card } from './ui';

type Props = { online: boolean; requested?: string; onResume?: (report: ActiveReporterReport) => void };
type Result =
  | { kind: 'loading' | 'empty' | 'error' }
  | { kind: 'active'; report: ActiveReporterReport; status?: SOSStatusResponse };

export default function ActiveReporterSos(props: Props) {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion,
    ApiClient.getSessionVersion);
  return <ReportLookup key={JSON.stringify([session, props.requested])}
    {...props} session={session} />;
}

function ReportLookup({ online, requested, onResume, session }: Props & { session: number }) {
  const router = useRouter();
  const [result, setResult] = useState<Result>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const isHome = requested === undefined;

  useFocusEffect(useCallback(() => {
    let focused = true;
    let busy = false;
    const current = () => focused && session === ApiClient.getSessionVersion();
    async function refresh() {
      if (!online || busy || !current()) return;
      busy = true;
      try {
        const report = await SOSService.getActiveReport();
        if (!current()) return;
        if (!report || (!isHome && report.reference !== requested)) {
          setResult({ kind: 'empty' });
          return;
        }
        const status = isHome ? undefined : await SOSService.getStatus(report.reference);
        if (current()) {
          setResult(status && status.reference !== report.reference
            ? { kind: 'error' } : { kind: 'active', report, status });
        }
      } catch {
        if (current()) setResult({ kind: 'error' });
      } finally {
        busy = false;
      }
    }
    setResult({ kind: 'loading' });
    void refresh();
    const timer = isHome && online ? setInterval(refresh, 10000) : undefined;
    return () => {
      focused = false;
      clearInterval(timer);
      setResult({ kind: 'loading' });
    };
  }, [online, requested, isHome, session, attempt]));

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
  }

  if (isHome) {
    if (!online || result.kind !== 'active') return null;
    const { report } = result;
    return (
      <Card>
        <Text accessibilityRole="header" style={smsStyles.value}>Active online SOS</Text>
        <Text style={smsStyles.body}>{report.type}</Text>
        <Button label="Resume tracking" fullWidth onPress={() => {
          if (onResume) onResume(report);
          else router.push({ pathname: '/(online)/active-report', params: { reference: report.reference } });
        }} />
      </Card>
    );
  }

  if (online && result.kind === 'active' && result.status) {
    const type = EMERGENCY_TYPES.find(item => getIncidentType(item.backendCode).apiType === result.report.type);
    return <ReporterTracking key={result.report.reference} reference={result.report.reference}
      initialStatus={result.status} kindText={result.report.type}
      emergencyNumber={type?.emergencyNumber ?? '112'} onDone={leave} />;
  }

  return (
    <SafeAreaView style={smsStyles.screen}>
      <AppBar title="Track your report" onBack={leave} />
      <Card>
        <Text accessibilityLiveRegion="polite" style={smsStyles.body}>
          {!online ? 'Reconnect to check your report.' :
            result.kind === 'error' ? 'Could not load tracking.' :
            result.kind === 'empty' ? 'This report is no longer available to resume.' :
            'Checking your active report…'}
        </Text>
        {online && result.kind === 'error' &&
          <Button label="Try again" onPress={() => setAttempt(value => value + 1)} />}
        <Button label="Back to Home" variant="secondary" onPress={leave} />
      </Card>
    </SafeAreaView>
  );
}
