/**
 * Live connection to /ws/guardians for approved guardians.
 * The socket only tells the screen to reload; the 10 s check stays as the base.
 * The token goes in a first message {"type":"auth","token":...}, not in the URL.
 */
export const GUARDIAN_SOCKET_RECONNECT_MS = 5000;

export type GuardianSocketState = 'connecting' | 'live' | 'offline';

export interface GuardianSocketLike {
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

/** The event name of a message that should make the screen reload, or null (AUTH_OK, junk). */
export function reloadEventName(message: any): string | null {
  if (!message || typeof message.event !== 'string' || message.event === '' || message.event === 'AUTH_OK') return null;
  return message.event;
}

export function reporterSafeIncidentId(message: any): number | undefined {
  if (message?.event !== 'ASSIGNMENT_CLOSED' || message.reason !== 'reporter_safe') return undefined;
  const id = message.incident_id;
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export type IncomingGuardianAlert = { incidentId: number };

export function incomingGuardianAlert(message: unknown): IncomingGuardianAlert | null {
  if (!message || typeof message !== 'object') return null;
  const event = message as { event?: unknown; incident_id?: unknown; incident?: { id?: unknown } };
  if (event.event !== 'GUARDIANS_PINGED' && event.event !== 'INCIDENT_ESCALATED') return null;
  const id = event.incident_id ?? event.incident?.id;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? { incidentId: id } : null;
}

/**
 * Keeps /ws/guardians open and calls onEvent for every server event. After a drop it
 * reconnects every few seconds. Returns a function that stops it.
 */
export function connectGuardianAlerts(opts: {
  url: string;
  getToken: () => Promise<string | null>;
  onEvent?: (event: string, safeIncidentId?: number) => void;
  onIncoming?: (alert: IncomingGuardianAlert) => void;
  onState?: (state: GuardianSocketState) => void;
  makeSocket?: (url: string) => GuardianSocketLike;
  setTimer?: (f: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  reconnectMs?: number;
}): () => void {
  const make = opts.makeSocket ?? ((url: string) => new WebSocket(url) as unknown as GuardianSocketLike);
  const setTimer = opts.setTimer ?? ((f: () => void, ms: number) => setTimeout(f, ms));
  const clearTimer = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as any));
  const wait = opts.reconnectMs ?? GUARDIAN_SOCKET_RECONNECT_MS;
  let stopped = false;
  let socket: GuardianSocketLike | null = null;
  let timer: unknown = null;

  const state = (s: GuardianSocketState) => {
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
    let s: GuardianSocketLike;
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
      if (stopped || socket !== s) return;
      const m = parseMessage(ev.data);
      if (!m) return;
      if (m.event === 'AUTH_OK') {
        state('live');
        return;
      }
      const name = reloadEventName(m);
      if (name) opts.onEvent?.(name, reporterSafeIncidentId(m));
      const incoming = incomingGuardianAlert(m);
      if (incoming) opts.onIncoming?.(incoming);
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
