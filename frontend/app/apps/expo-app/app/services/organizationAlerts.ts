/**
 * Logic for the organization alerts screen, kept apart from the screen so it can be tested.
 * The live socket only tells the screen to reload; the 10 s check stays as the base.
 */
import type { OrganizationAbilities, OrganizationIncident } from './api/organization.service';

export const SOCKET_RECONNECT_MS = 5000;

export type SocketState = 'connecting' | 'live' | 'offline';

export interface OrganizationAlert {
  incidentId: number;
  externalId: string | null;
  type: string;
  latitude: number | null;
  longitude: number | null;
  organizationId: number | null;
  organizationName: string | null;
}

/** An ORGANIZATION_ALERT message from /ws/organizations, or null for anything else. */
export function toOrganizationAlert(message: any): OrganizationAlert | null {
  if (!message || message.event !== 'ORGANIZATION_ALERT') return null;
  const i = message.incident;
  if (!i || typeof i.id !== 'number' || typeof i.type !== 'string') return null;
  return {
    incidentId: i.id,
    externalId: typeof i.external_id === 'string' ? i.external_id : null,
    type: i.type,
    latitude: typeof i.latitude === 'number' ? i.latitude : null,
    longitude: typeof i.longitude === 'number' ? i.longitude : null,
    organizationId: Number.isSafeInteger(message.organization?.id) ? message.organization.id : null,
    organizationName: typeof message.organization?.name === 'string' ? message.organization.name : null,
  };
}

/** Statuses the member may set on this incident: the allowed ones, minus the current one. */
export function statusChoices(
  abilities: OrganizationAbilities | null,
  incident: Pick<OrganizationIncident, 'status'>,
): string[] {
  if (!abilities || !abilities.can_update_status) return [];
  const current = String(incident.status || '').toLowerCase();
  if (current === 'resolved' || current === 'cancelled') return [];
  return abilities.allowed_statuses.filter((s) => s !== current);
}

export function statusLabel(status: string): string {
  return String(status || '').toLowerCase().replace(/_/g, ' ');
}

/** Plain words for what the status route answered. */
export function describeStatusError(error: any): string {
  const code = typeof error?.statusCode === 'number' ? error.statusCode : 0;
  if (code === 0) return 'Could not reach the server. Check your connection and try again.';
  if (code === 400) return 'The server did not accept that status.';
  if (code === 401) return 'Your sign-in is no longer valid. Sign in again.';
  if (code === 403) return 'Your organization or your role may not set that status on this incident.';
  if (code === 404) return 'This incident no longer exists.';
  if (code >= 500) return 'The server had a problem. Try again.';
  return 'The status was not changed.';
}

export interface SocketLike {
  onopen: ((ev?: any) => void) | null;
  onmessage: ((ev: { data: any }) => void) | null;
  onclose: ((ev?: any) => void) | null;
  onerror: ((ev?: any) => void) | null;
  send(data: string): void;
  close(): void;
}

function parseMessage(data: any): any {
  try {
    return JSON.parse(typeof data === 'string' ? data : String(data));
  } catch {
    return null;
  }
}

/**
 * Keeps a connection to /ws/organizations open. The token goes in a first message
 * {"type":"auth","token":...} (not in the URL, so it stays out of server logs); the server
 * answers AUTH_OK. After a drop it reconnects every few seconds. Returns a function that stops it.
 */
export function connectOrganizationAlerts(opts: {
  url: string;
  getToken: () => Promise<string | null>;
  onAlert: (alert: OrganizationAlert) => void;
  onState?: (state: SocketState) => void;
  makeSocket?: (url: string) => SocketLike;
  setTimer?: (f: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  reconnectMs?: number;
}): () => void {
  const make = opts.makeSocket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  const setTimer = opts.setTimer ?? ((f: () => void, ms: number) => setTimeout(f, ms));
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as any));
  const wait = opts.reconnectMs ?? SOCKET_RECONNECT_MS;
  let stopped = false;
  let socket: SocketLike | null = null;
  let timer: unknown = null;

  const state = (s: SocketState) => {
    if (!stopped) opts.onState?.(s);
  };
  const schedule = () => {
    if (stopped || timer !== null) return;
    timer = setTimer(() => {
      timer = null;
      void open();
    }, wait);
  };

  const open = async (): Promise<void> => {
    if (stopped) return;
    let token: string | null = null;
    try {
      token = await opts.getToken();
    } catch {
      token = null;
    }
    if (stopped) return;
    if (!token) {
      state('offline');
      schedule();
      return;
    }
    state('connecting');
    let s: SocketLike;
    try {
      s = make(opts.url);
    } catch {
      state('offline');
      schedule();
      return;
    }
    socket = s;
    let lostOnce = false;
    const lost = () => {
      if (lostOnce) return;
      lostOnce = true;
      if (socket === s) socket = null;
      if (stopped) return;
      state('offline');
      schedule();
    };
    s.onopen = () => {
      try {
        s.send(JSON.stringify({ type: 'auth', token }));
      } catch {
        lost();
      }
    };
    s.onmessage = (ev) => {
      const m = parseMessage(ev.data);
      if (!m) return;
      if (m.event === 'AUTH_OK') {
        state('live');
        return;
      }
      const alert = toOrganizationAlert(m);
      if (alert) opts.onAlert(alert);
    };
    s.onerror = () => {};
    s.onclose = lost;
  };

  void open();
  return () => {
    stopped = true;
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    const s = socket;
    socket = null;
    try {
      s?.close();
    } catch {
      // already closed
    }
  };
}
