/**
 * SMS Encoding Module for Bachau Emergency System
 * Handles encoding of emergency data into SMS format: SOS-{TYPE}-{GEOHASH}-{ID}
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
}

export class SMSEncodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SMSEncodeError';
  }
}

/**
 * Encode latitude and longitude into a geohash string
 * For now, using a simple placeholder - should be replaced with proper geohash encoding
 */
function encodeGeohash(lat: number, lng: number): string {
  // TODO: Implement proper geohash encoding library
  // This is a placeholder that creates a simple hash
  const latStr = Math.round(lat * 1000).toString(36);
  const lngStr = Math.round(lng * 1000).toString(36);
  return `${latStr}${lngStr}`.substring(0, 8);
}

/**
 * Generate a random incident ID
 */
function generateIncidentId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

/**
 * Encode incident data into emergency SMS format
 * 
 * @param incident - Incident data to encode
 * @returns Encoded SMS string in format: SOS-{TYPE}-{GEOHASH}-{ID}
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
    const smsMessage = `SOS-${emergencyCode}-${geohash}-${incidentId}`;
    
    // Validate message length (SMS has 160 character limit)
    if (smsMessage.length > 160) {
      throw new SMSEncodeError(`SMS message too long: ${smsMessage.length} characters. Maximum: 160`);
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