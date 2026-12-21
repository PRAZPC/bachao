// Helpers for the reporter's live screen after an online SOS: which step the alert is at, the pins for
// the map and the short text lines. Pure functions with no React Native imports, so they can be tested alone.
import { cleanPins, cleanRoute } from './mapHtml';
import type { MapPin } from './mapHtml';
import type { SOSStatusResponse } from './api/types';
import { SOS_STATUS_STALE_AFTER_MS } from './sosStatusPoller';

export type ReporterStep = 'sent' | 'accepted' | 'on_the_way' | 'arrived' | 'resolved' | 'cancelled';

type StatusLike = SOSStatusResponse | null | undefined;

function lower(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : '';
}

function isNum(value: unknown): value is number {
  return typeof value === 'number' && isFinite(value);
}

/** Where the alert stands. "on_the_way" needs a fresh guardian position from the server. */
export function reporterStep(status: StatusLike): ReporterStep {
  if (!status) return 'sent';
  const state = lower(status.status);
  if (state === 'resolved') return 'resolved';
  if (state === 'cancelled' || state === 'canceled') return 'cancelled';
  const guardian = status.guardian;
  if (!guardian) return 'sent';
  const stage = lower(guardian.stage);
  if (stage === 'arrived') return 'arrived';
  if (stage === 'accepted') {
    return isNum(guardian.latitude) && isNum(guardian.longitude) ? 'on_the_way' : 'accepted';
  }
  return 'sent';
}

// The server withholds a responder position after five minutes. Apply the same cap during outages.
const RESPONDER_POSITION_MAX_AGE_MS = 5 * 60 * 1000;

export function responderPositionExpiresAt(status: StatusLike, receivedAt: number): number | null {
  const guardian = status?.guardian;
  if (reporterStep(status) !== 'on_the_way' || !guardian ||
    !isNum(guardian.latitude) || !isNum(guardian.longitude)) return null;
  const age = isNum(guardian.position_age_s) ? Math.max(0, guardian.position_age_s) * 1000 : 0;
  return receivedAt + RESPONDER_POSITION_MAX_AGE_MS - age;
}

export function isResponderPositionStale(status: StatusLike): boolean {
  const age = status?.guardian?.position_age_s;
  return reporterStep(status) === 'on_the_way' && isNum(age) && age * 1000 >= SOS_STATUS_STALE_AFTER_MS;
}

export function reporterStepLabel(step: ReporterStep): string {
  switch (step) {
    case 'accepted':
      return 'A guardian accepted your alert';
    case 'on_the_way':
      return 'A guardian is on the way';
    case 'arrived':
      return 'The guardian has arrived';
    case 'resolved':
      return 'Resolved';
    case 'cancelled':
      return 'Alert cancelled';
    default:
      return 'Alert sent';
  }
}

/** "About 5 min away", or an empty string when the server sent no estimate. */
export function minutesAwayText(minutes: unknown): string {
  if (!isNum(minutes) || minutes < 0) return '';
  const m = Math.round(minutes);
  return m <= 1 ? 'About 1 min away' : `About ${m} min away`;
}

/** Your own pin (the alert position, or the phone's position until the server answers) and, while the guardian is on the way, theirs. */
export function reporterPins(
  status: StatusLike,
  fallback: { latitude: number; longitude: number } | null,
): MapPin[] {
  const pins: MapPin[] = [];
  const own =
    status && isNum(status.latitude) && isNum(status.longitude)
      ? { lat: status.latitude, lng: status.longitude }
      : fallback
        ? { lat: fallback.latitude, lng: fallback.longitude }
        : null;
  if (own) pins.push({ id: 'me', kind: 'me', lat: own.lat, lng: own.lng, title: 'You' });
  const guardian = status ? status.guardian : null;
  if (guardian && reporterStep(status) === 'on_the_way' && isNum(guardian.latitude) && isNum(guardian.longitude)) {
    pins.push({ id: 'guardian', kind: 'guardian', lat: guardian.latitude, lng: guardian.longitude, title: 'Guardian' });
  }
  return cleanPins(pins);
}

/** "Location confidence: high, responders search within about 150 m." or an empty string. */
export function locationLine(status: StatusLike): string {
  const confidence =
    status && typeof status.location_confidence === 'string' ? status.location_confidence.trim().toLowerCase() : '';
  const radius = status && isNum(status.search_radius_m) ? Math.round(status.search_radius_m) : null;
  const parts: string[] = [];
  if (confidence) parts.push(`Location confidence: ${confidence}`);
  if (radius !== null) parts.push(`responders search within about ${radius} m`);
  return parts.length ? `${parts.join(', ')}.` : '';
}

/** "Severity: critical" or an empty string. */
export function severityLine(status: StatusLike): string {
  const level = status && typeof status.severity_level === 'string' ? status.severity_level.trim().toLowerCase() : '';
  return level ? `Severity: ${level}` : '';
}

/** The road path to draw, only while the guardian is on the way. */
export function reporterRoute(status: StatusLike): [number, number][] {
  if (reporterStep(status) !== 'on_the_way') return [];
  const route = status && status.guardian ? status.guardian.route : null;
  return route ? cleanRoute(route.points) : [];
}

/** "About 7 min by road, 4.8 km", or an empty string when there is no usable road route. */
export function routeSummary(status: StatusLike): string {
  if (reporterStep(status) !== 'on_the_way') return '';
  const route = status && status.guardian ? status.guardian.route : null;
  if (!route || !isNum(route.minutes) || !isNum(route.distance_m) || route.minutes < 0 || route.distance_m < 0) return '';
  if (cleanRoute(route.points).length < 2) return '';
  const minutes = Math.max(1, Math.round(route.minutes));
  const distance =
    route.distance_m < 1000 ? `${Math.round(route.distance_m / 10) * 10} m` : `${(route.distance_m / 1000).toFixed(1)} km`;
  return `About ${minutes} min by road, ${distance}`;
}

/** The small note under the details: what the time means. */
export function reporterNote(status: StatusLike): string {
  const base = 'The guardian position updates about every 10 seconds.';
  return routeSummary(status)
    ? `The line follows roads on the map. The time is a driving estimate without traffic. ${base}`
    : `Minutes away is a straight-line estimate, not a driving route. ${base}`;
}
