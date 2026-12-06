// Builds the link that opens the phone's maps app with directions to an incident.
// Pure function with no React Native imports, so it can be tested on its own.

/** A directions link for a position, or null when the position is not usable. */
export function navigationUrl(lat: unknown, lng: unknown): string | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=driving`;
}
