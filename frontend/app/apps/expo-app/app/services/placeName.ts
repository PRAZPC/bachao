// Looks up a readable place name for a position on the web (Nominatim, OpenStreetMap, free, no key).
// Pure module with no React Native imports. A failed lookup returns null and never throws.
// Development use only: the public server has a usage policy (about 1 request a second, no heavy use).
// Move to a keyed free-tier provider before deployment. The coordinates go to that third party.

export interface PlaceName {
  address: string;
  city: string;
  area: string;
}

type FetchLike = (url: string, init?: { signal?: unknown }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

const cache = new Map<string, PlaceName>();
const CACHE_MAX = 50;

export function clearPlaceNameCache(): void {
  cache.clear();
}

/** "27.6890°, 85.3890°" */
export function coordinatesText(lat: number, lng: number): string {
  return `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Turns a Nominatim reverse answer into a short name, or null when it holds no usable name. */
export function parsePlaceName(json: unknown): PlaceName | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, unknown>;
  const a = j.address && typeof j.address === 'object' ? (j.address as Record<string, unknown>) : {};
  const road = str(a.road);
  const near = str(a.suburb) || str(a.neighbourhood) || str(a.quarter);
  const city = str(a.city) || str(a.town) || str(a.village) || str(a.municipality);
  const parts: string[] = [];
  if (road) parts.push(road);
  if (near && !parts.includes(near)) parts.push(near);
  let address = parts.join(', ');
  if (!address) address = city || str(a.state_district) || str(a.county) || str(a.state) || str(a.country);
  if (!address) address = str(j.display_name).split(',').slice(0, 2).join(',').trim();
  if (!address) return null;
  return { address, city, area: near || str(a.state_district) || str(a.county) || 'Unknown Area' };
}

const defaultFetch: FetchLike = (url, init) => fetch(url, init as any);

/** The place name for a position, or null (bad position, no internet, timeout, no name). Successes are cached. */
export async function fetchPlaceNameWeb(
  lat: number,
  lng: number,
  fetchFn: FetchLike = defaultFetch,
  timeoutMs = 5000,
): Promise<PlaceName | null> {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const url =
      'https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=en' +
      `&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        if (controller) controller.abort();
        resolve(null);
      }, timeoutMs);
    });
    const work = (async () => {
      const res = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
      if (!res || !res.ok) return null;
      return parsePlaceName(await res.json());
    })();
    const place = await Promise.race([work.catch(() => null), timeout]);
    if (place) {
      if (cache.size >= CACHE_MAX) {
        const first = cache.keys().next().value;
        if (first !== undefined) cache.delete(first);
      }
      cache.set(key, place);
    }
    return place;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
