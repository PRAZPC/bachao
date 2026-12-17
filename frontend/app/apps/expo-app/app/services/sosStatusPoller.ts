/**
 * Follows what happens to an alert after it was sent over the internet.
 * Asks the status route every few seconds until the alert is resolved or cancelled.
 * The last confirmed report state survives failed checks.
 */
import type { SOSStatusResponse } from './api/types';

export const SOS_STATUS_POLL_INTERVAL_MS = 10000;
export const SOS_STATUS_STALE_AFTER_MS = 120000;

function normalise(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

/** True for a status after which nothing more will change. */
export function isFinalSOSStatus(status: unknown): boolean {
  const s = normalise(status);
  return s === 'resolved' || s === 'cancelled' || s === 'canceled';
}

export type SOSConnection = 'connected' | 'retrying' | 'stale' | 'unavailable';

export interface SOSStatusPollerOptions {
  reference: string;
  fetchStatus: (reference: string) => Promise<SOSStatusResponse>;
  onStatus: (status: SOSStatusResponse) => void;
  onConnection?: (state: SOSConnection) => void;
  intervalMs?: number;
  // Timer functions can be replaced so the logic can be tested without waiting.
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Starts checking at once, then again intervalMs after each check has finished
 * (checks never overlap). Returns a function that stops everything.
 * Stops by itself on a final status, or when the server says it has no such alert (404).
 * Any other failure is ignored and the next check is scheduled as usual.
 */
export function startSOSStatusPolling(opts: SOSStatusPollerOptions): () => void {
  const intervalMs = opts.intervalMs ?? SOS_STATUS_POLL_INTERVAL_MS;
  const setTimer =
    opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    opts.clearTimer ?? ((handle: unknown) => clearTimeout(handle as any));

  let lastUpdate = Date.now();
  let stopped = false;
  let handle: unknown = null;

  const poll = async (): Promise<void> => {
    handle = null;
    if (stopped) return;

    let status: SOSStatusResponse | null = null;
    try {
      status = await opts.fetchStatus(opts.reference);
    } catch (error: any) {
      if (stopped) return;
      if (error?.statusCode === 404) {
        stopped = true;
        opts.onConnection?.('unavailable');
        return;
      }
    }
    if (stopped) return;

    // An empty or odd answer counts as a failed check.
    if (status && status.reference === opts.reference && typeof status.status === 'string') {
      lastUpdate = Date.now();
      opts.onConnection?.('connected');
      try {
        opts.onStatus(status);
      } catch {
        // A problem on screen must not end the checks.
      }
      if (isFinalSOSStatus(status.status)) {
        stopped = true;
        return;
      }
    } else {
      opts.onConnection?.(Date.now() - lastUpdate >= SOS_STATUS_STALE_AFTER_MS ? 'stale' : 'retrying');
    }
    handle = setTimer(poll, intervalMs);
  };

  void poll();

  return () => {
    stopped = true;
    if (handle !== null) {
      clearTimer(handle);
      handle = null;
    }
  };
}

/** " Guardian about 1.2 km away, updated 12 s ago." or an empty string when there is no fresh position. */
export function describeGuardianDistance(guardian: SOSStatusResponse['guardian'] | undefined): string {
  if (!guardian || typeof guardian.distance_km !== 'number' || typeof guardian.position_age_s !== 'number') return '';
  const meters = Math.round(guardian.distance_km * 1000);
  const dist = meters < 50 ? 'less than 50 m' : guardian.distance_km < 1 ? `about ${meters} m` : `about ${guardian.distance_km.toFixed(1)} km`;
  const age = guardian.position_age_s;
  const ago = age < 60 ? `${Math.round(age)} s` : `${Math.round(age / 60)} min`;
  return ` Guardian ${dist} away, updated ${ago} ago.`;
}

/** The title and text of the banner on the sent screen, for what is known so far. */
export function describeSOSStatus(
  status: SOSStatusResponse | null,
  reference: string,
  guardiansNotified: number,
): { title: string; text: string } {
  const sentText = `Responders have your alert (reference ${reference}). ${guardiansNotified} guardian(s) nearby were notified.`;
  if (!status) return { title: 'SOS sent', text: sentText };

  const state = normalise(status.status);
  if (state === 'resolved') {
    return { title: 'Resolved', text: 'This alert has been marked as resolved.' };
  }
  if (state === 'cancelled' || state === 'canceled') {
    return { title: 'Alert cancelled', text: 'This alert was cancelled.' };
  }

  const guardian = status.guardian;
  if (guardian) {
    const who = guardian.name ? guardian.name : 'A guardian';
    if (normalise(guardian.stage) === 'arrived') {
      return { title: 'Guardian arrived', text: `${who} has arrived at your location.` };
    }
    const eta =
      typeof guardian.estimated_arrival_min === 'number'
        ? ` Estimated arrival: about ${guardian.estimated_arrival_min} min.`
        : '';
    return { title: 'Guardian accepted', text: `${who} accepted your alert.${eta}${describeGuardianDistance(guardian)}` };
  }
  return { title: 'Alert received', text: sentText };
}
