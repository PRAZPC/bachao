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

// A local smoke test may open a composer, but it never supplies a recipient.
export function smsDraftRecipients(receiver: string | null, localSmoke: boolean): string[] | null {
  if (localSmoke) return [];
  return receiver ? [receiver] : null;
}
