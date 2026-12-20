/**
 * Logic for the guardian alerts screen, kept apart from the screen so it can be tested.
 */
import type { ActiveIncident, GuardianMyAlertResult } from './api/types';
import { cleanRoute } from './mapHtml';

export const GUARDIAN_LIST_INTERVAL_MS = 10000;
export const MAX_ARRIVAL_MINUTES = 1440;

export const SHARE_DEFAULT_DELAY_S = 30; // used when the server gives no hint
export const SHARE_MIN_DELAY_S = 5;
export const SHARE_MAX_DELAY_S = 120;
export const SHARE_BACKOFF_MAX_S = 60;

/** Seconds before the next position send: the server's hint, doubled after a failure (at most 60). */
export const guardianAlertPreviewKey = ['profile', 'guardian-alert-preview'] as const;

export function nextShareDelaySeconds(hint: unknown, lastDelayS: number, failed: boolean): number {
  if (failed) return Math.min(SHARE_BACKOFF_MAX_S, Math.max(SHARE_MIN_DELAY_S, lastDelayS) * 2);
  if (typeof hint === 'number' && isFinite(hint)) {
    return Math.min(SHARE_MAX_DELAY_S, Math.max(SHARE_MIN_DELAY_S, hint));
  }
  return SHARE_DEFAULT_DELAY_S;
}

export interface PositionSharingOptions {
  getPosition: () => Promise<{ latitude: number; longitude: number } | null>;
  send: (latitude: number, longitude: number) => Promise<{ next_update_in_s?: number | null } | null | undefined>;
  onSent?: (position: { latitude: number; longitude: number }) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

/**
 * Sends the guardian's position at once, then again after the delay the server asked for
 * (sends never overlap). Returns a function that stops it.
 */
export function startPositionSharing(opts: PositionSharingOptions): () => void {
  const setTimer = opts.setTimer ?? ((f: () => void, ms: number) => setTimeout(f, ms));
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as any));
  let stopped = false;
  let handle: unknown = null;
  let lastDelayS = SHARE_DEFAULT_DELAY_S;
  const run = async (): Promise<void> => {
    handle = null;
    if (stopped) return;
    let failed = false;
    let hint: unknown = null;
    try {
      const position = await opts.getPosition();
      if (position) {
        const out = await opts.send(position.latitude, position.longitude);
        hint = out ? out.next_update_in_s : null;
        if (!stopped && opts.onSent) opts.onSent(position);
      } else {
        failed = true;
      }
    } catch {
      failed = true;
    }
    if (stopped) return;
    lastDelayS = nextShareDelaySeconds(hint, lastDelayS, failed);
    handle = setTimer(run, lastDelayS * 1000);
  };
  void run();
  return () => {
    stopped = true;
    if (handle !== null) {
      clearTimer(handle);
      handle = null;
    }
  };
}

export type MyAlertRoute = { points: [number, number][]; distance_m: number; minutes: number };
export type MyAlert = {
  id: number;
  type: string;
  latitude: number;
  longitude: number;
  stage: 'ACCEPTED' | 'ARRIVED';
  route?: MyAlertRoute | null;
  reporter?: string | null;
};

/** The server's answer about the current alert, in the shape the screen keeps. */
export function toMyAlert(result: GuardianMyAlertResult | null | undefined): MyAlert | null {
  const a = result?.alert;
  if (!a) return null;
  return {
    id: a.id,
    type: a.type,
    latitude: a.latitude,
    longitude: a.longitude,
    stage: a.stage === 'ARRIVED' ? 'ARRIVED' : 'ACCEPTED',
    route: a.route ?? null,
    reporter: a.creator ?? null,
  };
}

/**
 * Tells a background check whether its answer is still safe to show.
 * snapshot() is taken before the check; the function it returns is false if an action
 * was running then, is running now, or happened in between.
 */
export function createActionClock() {
  let version = 0;
  let running = 0;
  return {
    begin() {
      running += 1;
      version += 1;
    },
    end() {
      running -= 1;
      version += 1;
    },
    snapshot(): () => boolean {
      const seen = version;
      return () => running === 0 && version === seen;
    },
  };
}

/** Whole minutes from 0 to 1440, or null when the text is not that. */
export function parseArrivalMinutes(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = parseInt(t, 10);
  return n <= MAX_ARRIVAL_MINUTES ? n : null;
}

/** Plain words for what the respond route answered. */
export function describeRespondError(error: any): string {
  const code = typeof error?.statusCode === 'number' ? error.statusCode : 0;
  if (code === 0) return 'Could not reach the server. Check your connection and try again.';
  if (code === 400) return 'The server did not accept that response.';
  if (code === 401) return 'Your sign-in is no longer valid. Sign in again.';
  if (code === 403) {
    return 'You cannot respond to this alert. It may not be assigned to you, or your guardian account is not approved.';
  }
  if (code === 404) return 'This alert no longer exists.';
  if (code === 409) return 'This alert was already taken or is closed.';
  if (code >= 500) return 'The server had a problem. Try again.';
  return 'The response was not accepted.';
}

/** The server sends times without a zone; they are UTC. */
export function parseServerTime(iso: string): number {
  const hasZone = /(Z|[+-]\d\d:?\d\d)$/.test(iso);
  return new Date(hasZone ? iso : iso + 'Z').getTime();
}

export function minutesAgo(iso: string, nowMs: number): number | null {
  const t = parseServerTime(iso);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.floor((nowMs - t) / 60000));
}

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const LEVEL_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** 0 (critical) to 3 (low). An alert from an older server has no level and counts as medium. */
export function severityRank(incident: ActiveIncident): number {
  const level = incident.severity_level;
  return typeof level === 'string' && level in LEVEL_RANK ? LEVEL_RANK[level] : 2;
}

/** Most severe first; inside a level nearest first when the guardian's position is known, otherwise newest first. */
export function sortIncidents(
  list: ActiveIncident[],
  origin: { lat: number; lng: number } | null,
): ActiveIncident[] {
  const copy = list.slice();
  const newest = (a: ActiveIncident, b: ActiveIncident) =>
    parseServerTime(b.created_at) - parseServerTime(a.created_at);
  if (!origin) return copy.sort((a, b) => severityRank(a) - severityRank(b) || newest(a, b));
  return copy.sort((a, b) => {
    const s = severityRank(a) - severityRank(b);
    if (s !== 0) return s;
    const d =
      distanceKm(origin.lat, origin.lng, a.latitude, a.longitude) -
      distanceKm(origin.lat, origin.lng, b.latitude, b.longitude);
    return d !== 0 ? d : newest(a, b);
  });
}

/**
 * Runs fn at once, then intervalMs after each run has finished (runs never overlap).
 * An error inside fn does not stop the loop. Returns a function that stops it.
 */
export function startRepeating(
  fn: () => Promise<void> | void,
  intervalMs: number = GUARDIAN_LIST_INTERVAL_MS,
  setTimer: (f: () => void, ms: number) => unknown = (f, ms) => setTimeout(f, ms),
  clearTimer: (handle: unknown) => void = (h) => clearTimeout(h as any),
): () => void {
  let stopped = false;
  let handle: unknown = null;
  const run = async (): Promise<void> => {
    handle = null;
    if (stopped) return;
    try {
      await fn();
    } catch {
      // the caller shows its own error; keep checking
    }
    if (stopped) return;
    handle = setTimer(run, intervalMs);
  };
  void run();
  return () => {
    stopped = true;
    if (handle !== null) {
      clearTimer(handle);
      handle = null;
    }
  };
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && isFinite(v);

/** The road path to draw on the guardian's map, only while the guardian is on the way. */
export function myAlertRoute(alert: MyAlert | null | undefined): [number, number][] {
  if (!alert || alert.stage !== 'ACCEPTED' || !alert.route) return [];
  return cleanRoute(alert.route.points);
}

/** "About 7 min by road, 4.8 km", or an empty string when there is no usable road route. */
export function myAlertRouteText(alert: MyAlert | null | undefined): string {
  if (!alert || alert.stage !== 'ACCEPTED' || !alert.route) return '';
  const route = alert.route;
  if (!isFiniteNumber(route.minutes) || !isFiniteNumber(route.distance_m) || route.minutes < 0 || route.distance_m < 0) return '';
  if (cleanRoute(route.points).length < 2) return '';
  const minutes = Math.max(1, Math.round(route.minutes));
  const distance =
    route.distance_m < 1000 ? `${Math.round(route.distance_m / 10) * 10} m` : `${(route.distance_m / 1000).toFixed(1)} km`;
  return `About ${minutes} min by road, ${distance}. The time is a driving estimate without traffic.`;
}
