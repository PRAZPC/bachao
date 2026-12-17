import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SOSService, type ActiveReporterReport, type ReporterAlert } from '../../app/services/api/sos.service';
import ApiClient from '../../app/services/api/client';
import { startRepeating } from '../../app/services/guardianIncidents';
import { readSmsHandoffDetails, type SmsHandoffDetails } from '../../app/services/smsHandoffStorage';

export function useCitizenAlerts(visible: boolean, online: boolean, session: number) {
  const [alerts, setAlerts] = useState<ReporterAlert[] | null>(null);
  const [active, setActive] = useState<ActiveReporterReport | null>(null);
  const [activeFresh, setActiveFresh] = useState(false);
  const [handoff, setHandoff] = useState<SmsHandoffDetails | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!visible) return;
    let focus = true;
    let loading = false;
    const current = () => focus && session === ApiClient.getSessionVersion();
    async function refresh() {
      if (!current() || loading || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      loading = true;
      const [feed, report] = await Promise.allSettled([SOSService.getAlerts(), SOSService.getActiveReport()]);
      loading = false;
      if (!current()) return;
      if (feed.status === 'fulfilled') setAlerts(feed.value);
      if (report.status === 'fulfilled') setActive(report.value);
      setActiveFresh(report.status === 'fulfilled');
      setState(feed.status === 'fulfilled' && report.status === 'fulfilled' ? 'ready' : 'failed');
    }
    void readSmsHandoffDetails().then(value => { if (current()) setHandoff(value); });
    setActiveFresh(false);
    if (!online) return () => { focus = false; };
    setState('loading');
    const stop = startRepeating(refresh);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => {
      focus = false;
      stop();
      subscription?.remove();
    };
  }, [attempt, online, session, visible]));

  return { alerts, active, activeFresh, handoff, state, retry: () => setAttempt(value => value + 1) };
}
