import { useForegroundLocation } from '../../app/hooks/useForegroundLocation';

export function useServiceLocation(enabled: boolean) {
  const { location, locating, denied, refreshLocation } = useForegroundLocation(enabled);
  return { location, locating, denied, refreshLocation };
}
