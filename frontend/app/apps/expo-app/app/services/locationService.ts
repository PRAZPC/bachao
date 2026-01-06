// frontend/app/expo-apps/app/services/locationService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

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

      // Reverse geocode to get address
      const addresses = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      const address = addresses[0];
      const readableAddress = this.formatAddress(address);

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        address: readableAddress,
        city: address?.city || 'Kathmandu',
        area: address?.district || address?.subregion || 'Unknown Area',
        timestamp: Date.now(),
        accuracy: location.coords.accuracy || 50,
      };
    } catch (error) {
      console.error('Error getting fresh location:', error);
      return null;
    }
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
}
