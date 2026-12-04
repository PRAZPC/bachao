// Checks the configured gateway number before the app opens an SMS to it.
// Returns the cleaned number (no spaces or dashes), or null when it is missing or not a phone number.

export function normalizeReceiver(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/[\s-]+/g, '');
  return /^\+?\d{7,15}$/.test(cleaned) ? cleaned : null;
}
