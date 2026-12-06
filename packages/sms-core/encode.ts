/**
 * SMS Encoding Module for Bachau Emergency System
 * Handles encoding of emergency data into SMS format: SOS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
 */

export const EmergencyTypes = {
  Medical: 'M',
  Police: 'P', 
  Fire: 'F',
  General: 'G',
  NaturalDisaster: 'N',
  Accident: 'A'
} as const;

export type EmergencyType = keyof typeof EmergencyTypes;

export interface IncidentData {
  type: EmergencyType;
  latitude: number;
  longitude: number;
  incidentId?: string;
  kindCode?: string;
}

export class SMSEncodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SMSEncodeError';
  }
}

/**
 * Proper geohash implementation for accurate location encoding
 */
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

function encodeGeohash(lat: number, lng: number, precision: number = 10): string {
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
 * Generate a random incident ID
 */
function generateIncidentId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Check the optional kind code: exactly two characters, 0-9 or A-Z.
 * What a code means is in backend/services/sub_types.py (the app keeps a copy in app/data/subTypeCodes.ts);
 * this package only carries the code.
 */
function normalizeKindCode(code: string): string {
  const upper = code.toUpperCase();
  if (!/^[0-9A-Z]{2}$/.test(upper)) {
    throw new SMSEncodeError(`Invalid kind code: ${code}. Must be two characters, 0-9 or A-Z`);
  }
  return upper;
}

/**
 * Encode incident data into emergency SMS format
 * 
 * @param incident - Incident data to encode
 * @returns Encoded SMS string in format: SOS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
 * @throws SMSEncodeError if encoding fails or data is invalid
 */
export function encodeSMS(incident: IncidentData): string {
  try {
    // Validate emergency type
    if (!(incident.type in EmergencyTypes)) {
      throw new SMSEncodeError(`Invalid emergency type: ${incident.type}. Valid types: ${Object.keys(EmergencyTypes).join(', ')}`);
    }

    // Validate coordinates
    if (incident.latitude < -90 || incident.latitude > 90) {
      throw new SMSEncodeError(`Invalid latitude: ${incident.latitude}. Must be between -90 and 90`);
    }
    
    if (incident.longitude < -180 || incident.longitude > 180) {
      throw new SMSEncodeError(`Invalid longitude: ${incident.longitude}. Must be between -180 and 180`);
    }

    // Get emergency code
    const emergencyCode = EmergencyTypes[incident.type];
    
    // Encode coordinates to geohash
    const geohash = encodeGeohash(incident.latitude, incident.longitude);
    
    // Use provided incident ID or generate one
    const incidentId = incident.incidentId || generateIncidentId();
    
    // Construct SMS message
    // Optional kind code goes last, after the ID
    const kind = incident.kindCode ? `-${normalizeKindCode(incident.kindCode)}` : '';
    const smsMessage = `SOS-${emergencyCode}-${geohash}-${incidentId}${kind}`;
    
    // Validate message length (increased for better accuracy - concatenated SMS up to 320 chars)
    if (smsMessage.length > 320) {
      throw new SMSEncodeError(`SMS message too long: ${smsMessage.length} characters. Maximum: 320`);
    }
    
    return smsMessage;
    
  } catch (error) {
    if (error instanceof SMSEncodeError) {
      throw error;
    }
    throw new SMSEncodeError(`SMS encode failed: ${error.message}`);
  }
}

/**
 * Validate incident data before encoding
 */
export function validateIncidentData(incident: IncidentData): boolean {
  try {
    encodeSMS(incident);
    return true;
  } catch (SMSEncodeError) {
    return false;
  }
}

/**
 * Decode emergency type code back to readable string
 */
export function getEmergencyTypeName(code: string): string | null {
  const entry = Object.entries(EmergencyTypes).find(([, value]) => value === code);
  return entry ? entry[0] : null;
}