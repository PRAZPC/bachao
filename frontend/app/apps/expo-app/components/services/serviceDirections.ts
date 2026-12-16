import { API_ENDPOINTS } from '../../app/config/api.config';
import ApiClient from '../../app/services/api/client';
import { cleanRoute } from '../../app/services/mapHtml';
import type { ServiceLocation } from './serviceDirectory';

export type ServiceRoute = {
  points: [number, number][];
  distance_m: number;
  minutes: number;
};

export async function getServiceRoute(origin: ServiceLocation, destination: ServiceLocation) {
  const { route } = await ApiClient.post<{ route: ServiceRoute | null }>(
    API_ENDPOINTS.DIRECTIONS,
    {
      origin: { latitude: origin.latitude, longitude: origin.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
    },
    { timeoutMs: 6000, retries: 0, skipUnauthorizedRedirect: true },
  );
  if (!route || !Number.isFinite(route.distance_m) || route.distance_m < 0 ||
      !Number.isFinite(route.minutes) || route.minutes < 1) return null;
  const points = cleanRoute(route.points);
  return points.length >= 2 ? { ...route, points } : null;
}
