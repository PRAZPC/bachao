// frontend/app/expo-apps/app/services/locationService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { coordinatesText, fetchPlaceNameWeb } from './placeName';

export interface CachedLocation {
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  area: string;
  timestamp: number;
  accuracy: number;
}

const LOCATION_CACHE_KEY = 'bachau_location_cache';
const MAX_CACHE_AGE = 30 * 60 * 1000; // 30 minutes
const DISTANCE_THRESHOLD = 5000; // 5km in meters
const CACHE_EXPIRY_KEY = 'bachau_location_cache_expiry';
const LAST_GPS_FIX_KEY = 'bachao_last_gps_fix';
const SOS_GPS_TIMEOUT_MS = 8000;
const FRESH_MAX_AGE_MS = 60 * 1000;

// A real position for an SOS. accuracyM is null when the phone did not say.
// timestamp is when the position was taken, so the age is always Date.now() - timestamp.
export type SOSFix = {
  kind: 'fresh' | 'last_known';
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  timestamp: number;
};
export type SOSLocation = SOSFix | { kind: 'unavailable' };

export class LocationService {
  /**
   * Get current location with caching logic
   */
  static async getCurrentLocation(): Promise<CachedLocation> {
    try {
      // Try to get fresh location first
      const freshLocation = await this.getFreshLocation();

      // Get cached location
      const cachedLocation = await this.getCachedLocation();

      if (!freshLocation) {
        // No fresh location, return cached if available
        if (cachedLocation) {
          console.log('Using cached location (no fresh location available)');
          return cachedLocation;
        }
        // Fallback to default Kathmandu location
        return this.getDefaultLocation();
      }

      if (!cachedLocation) {
        // No cache, use fresh location and cache it
        await this.cacheLocation(freshLocation);
        console.log('Using fresh location (no cache available)');
        return freshLocation;
      }

      // Calculate distance between fresh and cached locations
      const distance = this.calculateDistance(
        freshLocation.latitude,
        freshLocation.longitude,
        cachedLocation.latitude,
        cachedLocation.longitude,
      );

      if (distance > DISTANCE_THRESHOLD) {
        // Location changed significantly, use fresh location
        console.log(
          `Location changed by ${distance.toFixed(0)}m, using fresh location`,
        );
        await this.cacheLocation(freshLocation);
        return freshLocation;
      }

      // Check if cache is expired
      const cacheAge = Date.now() - cachedLocation.timestamp;
      if (cacheAge > MAX_CACHE_AGE) {
        console.log('Cache expired, updating with fresh location');
        await this.cacheLocation(freshLocation);
        return freshLocation;
      }

      // Use cached location (it's recent and close enough)
      console.log('Using cached location (recent and within threshold)');
      return cachedLocation;
    } catch (error) {
      console.error('Error getting location:', error);
      // Try to return cached location as fallback
      const cachedLocation = await this.getCachedLocation();
      if (cachedLocation) {
        return cachedLocation;
      }
      return this.getDefaultLocation();
    }
  }

  /**
   * Get fresh location from GPS
   */
  private static async getFreshLocation(): Promise<CachedLocation | null> {
    try {
      // Request permissions
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.log('Location permission denied');
        return null;
      }

      // Get current position
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000,
      });

      // The place name is separate from the position: a failed lookup never loses the position.
      const place = await this.lookupPlace(location.coords.latitude, location.coords.longitude);

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        address: place.address,
        city: place.city,
        area: place.area,
        timestamp: Date.now(),
        accuracy: location.coords.accuracy || 50,
      };
    } catch (error) {
      console.error('Error getting fresh location:', error);
      return null;
    }
  }

  /**
   * A readable place name for a position. Never throws. Web: Nominatim. Phone: the device geocoder.
   * With no name the address is the coordinates.
   */
  private static async lookupPlace(
    lat: number,
    lng: number,
  ): Promise<{ address: string; city: string; area: string }> {
    try {
      if (Platform.OS === 'web') {
        const web = await fetchPlaceNameWeb(lat, lng);
        if (web) return web;
      } else {
        const addresses = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        const a = addresses && addresses.length > 0 ? addresses[0] : null;
        if (a) {
          const text = this.formatAddress(a);
          if (text !== 'Location Unknown') {
            return { address: text, city: a.city || '', area: a.district || a.subregion || 'Unknown Area' };
          }
        }
      }
    } catch (error) {
      console.log('Place name lookup failed:', error);
    }
    return { address: coordinatesText(lat, lng), city: '', area: 'Unknown Area' };
  }

  /**
   * Get cached location from AsyncStorage
   */
  private static async getCachedLocation(): Promise<CachedLocation | null> {
    try {
      const cached = await AsyncStorage.getItem(LOCATION_CACHE_KEY);
      if (!cached) return null;

      const location = JSON.parse(cached) as CachedLocation;

      // Validate cached location
      if (
        !location.latitude ||
        !location.longitude ||
        !location.timestamp ||
        Math.abs(location.latitude) > 90 ||
        Math.abs(location.longitude) > 180
      ) {
        await AsyncStorage.removeItem(LOCATION_CACHE_KEY);
        return null;
      }

      return location;
    } catch (error) {
      console.error('Error reading cached location:', error);
      return null;
    }
  }

  /**
   * Cache location to AsyncStorage
   */
  private static async cacheLocation(location: CachedLocation): Promise<void> {
    try {
      await AsyncStorage.setItem(LOCATION_CACHE_KEY, JSON.stringify(location));
      await AsyncStorage.setItem(
        CACHE_EXPIRY_KEY,
        (Date.now() + MAX_CACHE_AGE).toString(),
      );
      console.log('Location cached successfully');
    } catch (error) {
      console.error('Error caching location:', error);
    }
  }

  /**
   * Force update location cache (for online sync)
   */
  static async forceUpdateLocation(): Promise<CachedLocation> {
    try {
      const freshLocation = await this.getFreshLocation();
      if (freshLocation) {
        await this.cacheLocation(freshLocation);
        return freshLocation;
      }
      throw new Error('Could not get fresh location');
    } catch (error) {
      console.error('Error force updating location:', error);
      const cached = await this.getCachedLocation();
      if (cached) return cached;
      return this.getDefaultLocation();
    }
  }

  /**
   * Clear location cache
   */
  static async clearCache(): Promise<void> {
    try {
      await AsyncStorage.removeItem(LOCATION_CACHE_KEY);
      await AsyncStorage.removeItem(CACHE_EXPIRY_KEY);
      console.log('Location cache cleared');
    } catch (error) {
      console.error('Error clearing location cache:', error);
    }
  }

  /**
   * Calculate distance between two coordinates in meters
   */
  private static calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  /**
   * Format address for display
   */
  private static formatAddress(
    address: Location.LocationGeocodedAddress | null,
  ): string {
    if (!address) return 'Location Unknown';

    const parts = [];
    if (address.name) parts.push(address.name);
    if (address.street) parts.push(address.street);
    if (address.district && !parts.includes(address.district))
      parts.push(address.district);

    if (parts.length > 0) {
      return parts.join(', ');
    }

    if (address.city) return address.city;
    if (address.region) return address.region;
    if (address.country) return address.country;

    return 'Location Unknown';
  }

  /**
   * Get default Kathmandu location
   */
  public static getDefaultLocation(): CachedLocation {
    return {
      latitude: 27.671,
      longitude: 85.324,
      address: 'Kathmandu, Nepal',
      city: 'Kathmandu',
      area: 'Kathmandu Valley',
      timestamp: Date.now(),
      accuracy: 5000, // Low accuracy for default location
    };
  }

  /**
   * Get location display text based on accuracy and distance
   */
  static getLocationDisplay(location: CachedLocation): {
    displayText: string;
    showCoordinates: boolean;
    accuracy: string;
  } {
    const distanceFromCache = this.calculateDistance(
      location.latitude,
      location.longitude,
      this.getDefaultLocation().latitude,
      this.getDefaultLocation().longitude,
    );

    // If accuracy is poor or far from default location, show coordinates
    const showCoordinates =
      location.accuracy > 1000 || distanceFromCache > 10000;

    let displayText = location.address;
    if (showCoordinates) {
      displayText = `${location.latitude.toFixed(4)}°, ${location.longitude.toFixed(4)}°`;
    }

    let accuracy = 'GPS';
    if (location.accuracy < 50) accuracy = 'High Accuracy';
    else if (location.accuracy < 200) accuracy = 'Good';
    else if (location.accuracy < 1000) accuracy = 'Approximate';
    else accuracy = 'Low Accuracy';

    return { displayText, showCoordinates, accuracy };
  }

  /**
   * Position for an SOS report. Never returns the Kathmandu default point.
   * Tries raw GPS (8 s limit, no reverse geocoding, so it works without internet),
   * then the newest of: the OS last-known position, our own saved fix, the old cache.
   * Returns kind 'unavailable' when no real position exists.
   */
  static async getLocationForSOS(): Promise<SOSLocation> {
    const gps = await this.getGpsFixForSOS(SOS_GPS_TIMEOUT_MS);
    if (gps) {
      await this.saveLastGpsFix(gps);
      if (gps.kind === 'fresh') return gps;
    }

    const candidates: SOSFix[] = [];
    if (gps) candidates.push(gps);
    candidates.push(...(await this.getStoredFixes()));

    if (candidates.length === 0) return { kind: 'unavailable' };
    candidates.sort((a, b) => b.timestamp - a.timestamp);
    return candidates[0];
  }

  private static isRealPoint(lat: unknown, lng: unknown): boolean {
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!isFinite(lat) || !isFinite(lng)) return false;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
    if (lat === 0 && lng === 0) return false;
    const d = this.getDefaultLocation();
    if (lat === d.latitude && lng === d.longitude) return false;
    return true;
  }

  private static async getGpsFixForSOS(timeoutMs: number): Promise<SOSFix | null> {
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted' && perm.canAskAgain) {
        perm = await Location.requestForegroundPermissionsAsync();
      }
      if (perm.status !== 'granted') return null;

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      });
      const gps = Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);
      const pos = await Promise.race([gps, timeout]);
      if (timer) clearTimeout(timer);

      if (!pos || !this.isRealPoint(pos.coords.latitude, pos.coords.longitude)) {
        return null;
      }
      const timestamp = pos.timestamp || Date.now();
      return {
        kind: Date.now() - timestamp <= FRESH_MAX_AGE_MS ? 'fresh' : 'last_known',
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracyM: pos.coords.accuracy ?? null,
        timestamp,
      };
    } catch (error) {
      console.error('Error getting GPS fix for SOS:', error);
      return null;
    }
  }

  private static async saveLastGpsFix(fix: SOSFix): Promise<void> {
    try {
      await AsyncStorage.setItem(
        LAST_GPS_FIX_KEY,
        JSON.stringify({
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracyM: fix.accuracyM,
          timestamp: fix.timestamp,
        }),
      );
    } catch {
      // not critical
    }
  }

  private static async getStoredFixes(): Promise<SOSFix[]> {
    const out: SOSFix[] = [];
    const add = (lat: unknown, lng: unknown, acc: unknown, ts: unknown) => {
      if (!this.isRealPoint(lat, lng)) return;
      if (typeof ts !== 'number' || !isFinite(ts) || ts <= 0) return;
      out.push({
        kind: 'last_known',
        latitude: lat as number,
        longitude: lng as number,
        accuracyM: typeof acc === 'number' && isFinite(acc) ? acc : null,
        timestamp: ts,
      });
    };

    try {
      const last = await Location.getLastKnownPositionAsync();
      if (last) add(last.coords.latitude, last.coords.longitude, last.coords.accuracy, last.timestamp);
    } catch {
      // permission denied or not available
    }

    try {
      const raw = await AsyncStorage.getItem(LAST_GPS_FIX_KEY);
      if (raw) {
        const f = JSON.parse(raw);
        add(f.latitude, f.longitude, f.accuracyM, f.timestamp);
      }
    } catch {
      // ignore a damaged entry
    }

    try {
      const cached = await this.getCachedLocation();
      if (cached) add(cached.latitude, cached.longitude, cached.accuracy, cached.timestamp);
    } catch {
      // ignore
    }

    return out;
  }
}
