import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { UserService } from '../services/api';

type Delivery = {
  id: string;
  resendAt: number;
  expiresAt: number;
};

export function usePhoneCode(phone: string) {
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [sending, setSending] = useState(!!phone);
  const [sendFailure, setSendFailure] = useState<'connection' | 'request' | null>(null);
  const [now, setNow] = useState(Date.now);
  const pending = useRef<Promise<boolean> | null>(null);

  const send = useCallback((): Promise<boolean> => {
    if (!phone) return Promise.resolve(false);
    if (pending.current) return pending.current;

    setSending(true);
    setSendFailure(null);
    const request = UserService.requestPhoneCode(phone).then(receipt => {
      const receivedAt = Date.now();
      setNow(receivedAt);
      setDelivery({
        id: receipt.challenge_id,
        resendAt: receivedAt + receipt.retry_after_seconds * 1000,
        expiresAt: receivedAt + receipt.expires_in_seconds * 1000,
      });
      return true;
    }, (error: unknown) => {
      const status = (error as { statusCode?: number } | null)?.statusCode;
      setSendFailure(status === 0 ? 'connection' : 'request');
      return false;
    }).finally(() => {
      pending.current = null;
      setSending(false);
    });
    pending.current = request;
    return request;
  }, [phone]);

  useEffect(() => { void send(); }, [send]);

  useEffect(() => {
    if (!delivery) return;
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 1000);
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') update();
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [delivery]);

  function expire() {
    setDelivery(current => current ? { ...current, expiresAt: 0, resendAt: 0 } : null);
  }

  const seconds = delivery ? Math.max(0, Math.ceil((delivery.resendAt - now) / 1000)) : 0;
  const expired = !!delivery && delivery.expiresAt <= now;
  return { delivery, sending, sendFailure, seconds, expired, send, expire };
}
