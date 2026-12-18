import { useEffect, useMemo, useState } from 'react';
import { LocationService } from '../services/locationService';
import { coordinatesText } from '../services/placeName';

type Point = { latitude: number; longitude: number };

export function usePositionPlace(point: Point | null) {
  const lat = point ? Number(point.latitude.toFixed(4)) : null;
  const lng = point ? Number(point.longitude.toFixed(4)) : null;
  const [resolved, setResolved] = useState<{
    lat: number; lng: number; place: Awaited<ReturnType<typeof LocationService.lookupPlace>>;
  }>();
  useEffect(() => {
    if (lat == null || lng == null) return;
    let active = true;
    void LocationService.lookupPlace(lat, lng).then(place => {
      if (active) setResolved({ lat, lng, place });
    });
    return () => { active = false; };
  }, [lat, lng]);

  return useMemo(() => {
    if (!point) return null;
    if (resolved && resolved.lat === lat && resolved.lng === lng && resolved.place.address !== coordinatesText(resolved.lat, resolved.lng)) {
      return resolved.place;
    }
    return { address: coordinatesText(point.latitude, point.longitude), city: '', area: '' };
  }, [point, lat, lng, resolved]);
}

export function usePositionLabel(point: Point | null) {
  return usePositionPlace(point)?.address ?? null;
}
