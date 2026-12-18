import { useEffect, useState } from 'react';
import { LocationService } from '../services/locationService';
import { coordinatesText } from '../services/placeName';

export function usePositionLabel(point: { latitude: number; longitude: number } | null) {
  const latitude = point?.latitude;
  const longitude = point?.longitude;
  const [resolved, setResolved] = useState<{ latitude: number; longitude: number; address: string }>();

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    let active = true;
    void LocationService.lookupPlace(latitude, longitude).then(({ address }) => {
      if (active) setResolved({ latitude, longitude, address });
    });
    return () => { active = false; };
  }, [latitude, longitude]);

  if (latitude == null || longitude == null) return null;
  return resolved?.latitude === latitude && resolved.longitude === longitude
    ? resolved.address
    : coordinatesText(latitude, longitude);
}
