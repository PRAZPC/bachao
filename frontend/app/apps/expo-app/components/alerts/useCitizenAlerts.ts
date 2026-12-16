import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { SOSService, type ActiveReporterReport, type ReporterAlert } from '../../app/services/api/sos.service';
import ApiClient from '../../app/services/api/client';
import { readSmsHandoff } from '../../app/services/smsHandoffStorage';

export function useCitizenAlerts(visible: boolean, online: boolean, session: number) {
  const [alerts, setAlerts] = useState<ReporterAlert[] | null>(null);
  const [active, setActive] = useState<ActiveReporterReport | null>(null);
  const [packet, setPacket] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!visible) return;
    let focus = true;
    const current = () => focus && session === ApiClient.getSessionVersion();
    void readSmsHandoff().then(value => { if (current()) setPacket(value); });
    if (online) {
      setState('loading');
      void SOSService.getAlerts().then(result => {
        if (!current()) return;
        setAlerts(result);
        setState('ready');
      }).catch(() => { if (current()) setState('failed'); });
      void SOSService.getActiveReport().then(result => {
        if (current()) setActive(result);
      }).catch(() => { if (current()) setActive(null); });
    }
    return () => { focus = false; };
  }, [attempt, online, session, visible]));

  return { alerts, active, packet, state, retry: () => setAttempt(value => value + 1) };
}
