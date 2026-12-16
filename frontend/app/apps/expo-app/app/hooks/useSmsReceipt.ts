import { useCallback, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { API_ENDPOINTS } from '../config/api.config';
import ApiClient from '../services/api/client';
import SOSService from '../services/api/sos.service';
import { reporterStep, reporterStepLabel } from '../services/reporterLive';

type Receipt = { status: 'received'; reference: string } | { status: 'unconfirmed' };

export function useSmsReceipt({ packet, online, onReceiptChange }: {
  packet: string | null;
  online: boolean;
  onReceiptChange: (packet: string) => void;
}) {
  const [reference, setReference] = useState('');
  const [statusLabel, setStatusLabel] = useState('');
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!packet) return;
    let active = true;
    let pending = false;

    async function check() {
      if (!packet || !online || pending || !active) return;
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

  return { reference, statusLabel, checking, failed, checkAgain: () => setAttempt(value => value + 1) };
}
