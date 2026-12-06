/**
 * A random id for one press of the SOS button. The request is retried with the same body,
 * so the server can tell a retry from a new alert. Never throws.
 */
export function makeRequestId(): string {
  try {
    const c: any = (globalThis as any).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  } catch {
    // fall through to the simple id
  }
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 20; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return `req-${Date.now().toString(36)}-${out}`;
}
