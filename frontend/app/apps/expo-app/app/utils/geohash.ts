/**
 * Geohash implementation for accurate latitude/longitude encoding
 * 
 * Geohash precision levels:
 * - 8 characters: ±19 meter precision
 * - 9 characters: ±2.4 meter precision  
 * - 10 characters: ±60 cm precision
 * 
 * For emergency services, 8-character geohash provides sufficient accuracy
 * while keeping SMS messages under 160 character limit.
 */

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Encode latitude and longitude into geohash string
 * @param lat Latitude (-90 to 90)
 * @param lng Longitude (-180 to 180)
 * @param precision Number of characters in geohash (default: 8)
 * @returns Geohash string
 */
export function encodeGeohash(lat: number, lng: number, precision: number = 8): string {
  let latRange = [-90, 90];
  let lngRange = [-180, 180];
  let geohash = '';
  let bits = 0;
  let bit = 0;
  let even = true; // Start with longitude

  while (geohash.length < precision) {
    if (even) {
      // Process longitude
      const mid = (lngRange[0] + lngRange[1]) / 2;
      if (lng >= mid) {
        bits = (bits << 1) + 1;
        lngRange[0] = mid;
      } else {
        bits = bits << 1;
        lngRange[1] = mid;
      }
    } else {
      // Process latitude
      const mid = (latRange[0] + latRange[1]) / 2;
      if (lat >= mid) {
        bits = (bits << 1) + 1;
        latRange[0] = mid;
      } else {
        bits = bits << 1;
        latRange[1] = mid;
      }
    }

    even = !even;
    bit++;

    if (bit === 5) {
      geohash += BASE32[bits];
      bits = 0;
      bit = 0;
    }
  }

  return geohash;
}

/**
 * Decode geohash string back to latitude and longitude
 * @param geohash Geohash string
 * @returns Object with lat, lng, and error bounds
 */
export function decodeGeohash(geohash: string): { 
  lat: number; 
  lng: number; 
  latError: number; 
  lngError: number 
} {
  let latRange = [-90, 90];
  let lngRange = [-180, 180];
  let even = true; // Start with longitude

  for (let i = 0; i < geohash.length; i++) {
    const char = geohash[i];
    const idx = BASE32.indexOf(char);
    
    if (idx === -1) {
      throw new Error(`Invalid geohash character: ${char}`);
    }

    for (let j = 4; j >= 0; j--) {
      const bit = (idx >> j) & 1;
      
      if (even) {
        // Process longitude
        const mid = (lngRange[0] + lngRange[1]) / 2;
        if (bit === 1) {
          lngRange[0] = mid;
        } else {
          lngRange[1] = mid;
        }
      } else {
        // Process latitude
        const mid = (latRange[0] + latRange[1]) / 2;
        if (bit === 1) {
          latRange[0] = mid;
        } else {
          latRange[1] = mid;
        }
      }
      
      even = !even;
    }
  }

  const lat = (latRange[0] + latRange[1]) / 2;
  const lng = (lngRange[0] + lngRange[1]) / 2;
  const latError = (latRange[1] - latRange[0]) / 2;
  const lngError = (lngRange[1] - lngRange[0]) / 2;

  return { lat, lng, latError, lngError };
}

/**
 * Get precision info for different geohash lengths
 */
export function getGeohashPrecision(length: number): { 
  latError: number; 
  lngError: number; 
  description: string 
} {
  // Approximate error bounds for different geohash lengths
  const precisions: Record<number, { latError: number; lngError: number; description: string }> = {
    6: { latError: 0.61, lngError: 1.19, description: "±610m latitude, ±1.19km longitude" },
    7: { latError: 0.076, lngError: 0.15, description: "±76m latitude, ±150m longitude" },
    8: { latError: 0.019, lngError: 0.019, description: "±19m latitude, ±19m longitude" },
    9: { latError: 0.0024, lngError: 0.0024, description: "±2.4m latitude, ±2.4m longitude" },
    10: { latError: 0.0006, lngError: 0.0006, description: "±60cm latitude, ±60cm longitude" }
  };

  return precisions[length] || precisions[8];
}