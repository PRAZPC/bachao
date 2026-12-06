// frontend/app/expo-apps/app/utils/smsEncoder.ts
import { normalizeReceiver } from './smsReceiver';
// Import proper geohash implementation
import { encodeGeohash as encodeGeoHash } from './geohash';
import { getSubTypeCode } from '../data/subTypeCodes';

/**
 * SMS Encoding Module for Bachau Emergency System
 * Handles encoding of emergency data into SMS format: SMS-{TYPE}-{GEOHASH}-{ID}
 * MUST MATCH BACKEND DECODING LOGIC
 */

export const EmergencyTypes = {
  Medical: 'M',
  Police: 'P',
  Fire: 'F',
  General: 'G',
  NaturalDisaster: 'N',
  Accident: 'A',
} as const;

// The backend code (M, P, F, G, N, A) is the single source of truth. It comes from
// data/emergencyData.ts (getBackendCodeForEmergency). This table turns a code into the
// encoder's type name and into the type name the online SOS API expects.
type IncidentTypeInfo = { encoderType: keyof typeof EmergencyTypes; apiType: string };

const CODE_TO_TYPE: Record<string, IncidentTypeInfo> = {
  M: { encoderType: 'Medical', apiType: 'Medical' },
  P: { encoderType: 'Police', apiType: 'Police' },
  F: { encoderType: 'Fire', apiType: 'Fire' },
  G: { encoderType: 'General', apiType: 'General' },
  N: { encoderType: 'NaturalDisaster', apiType: 'Natural Disaster' },
  A: { encoderType: 'Accident', apiType: 'Accident' },
};

export function getIncidentType(code: string): IncidentTypeInfo {
  return CODE_TO_TYPE[code] ?? CODE_TO_TYPE.G;
}

// Map sub-emergency types
export const SubEmergencyTypeMap: Record<string, string> = {
  // Medical sub-types
  accident: 'A',
  heart: 'M', // Heart attack is Medical
  injury: 'M', // Injury is Medical
  maternity: 'M', // Maternity is Medical
  breathing: 'M', // Breathing difficulty is Medical

  // Police sub-types
  assault: 'P',
  robbery: 'P',
  threat: 'P',
  missing: 'P',
  traffic: 'P', // Traffic accident is Police

  // Fire sub-types
  fire: 'F',
  rescue: 'F', // Rescue is Fire
  explosion: 'F',
  gas: 'F',
  electrical: 'F',

  // Default fallback
  other: 'G',
} as const;

export interface IncidentData {
  type: keyof typeof EmergencyTypes;
  subType?: string;
  // Kind key such as medical.heart. Its two-character code is added to the text when it is known.
  subTypeKey?: string;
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
 * Encode coordinates using proper geohash algorithm
 * Uses 10-character geohash for ±60cm accuracy
 */
function encodeGeohash(lat: number, lng: number): string {
  // Use 10-character geohash for high precision (±60cm accuracy)
  // This is much more accurate than the previous placeholder
  return encodeGeoHash(lat, lng, 10);
}

/**
 * Generate a random incident ID (2-8 characters alphanumeric)
 */
function generateIncidentId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Encode incident data into emergency SMS format
 * FORMAT: SMS-{TYPE}-{GEOHASH}-{ID}
 *
 * @param incident - Incident data to encode
 * @returns Encoded SMS string
 * @throws SMSEncodeError if encoding fails
 */
export function encodeSMS(incident: IncidentData): string {
  try {
    // Validate coordinates
    if (incident.latitude < -90 || incident.latitude > 90) {
      throw new SMSEncodeError(`Invalid latitude: ${incident.latitude}`);
    }

    if (incident.longitude < -180 || incident.longitude > 180) {
      throw new SMSEncodeError(`Invalid longitude: ${incident.longitude}`);
    }

    // Determine emergency code from type or subType
    let emergencyCode: string;

    if (incident.subType && SubEmergencyTypeMap[incident.subType]) {
      // Use subType code if available
      emergencyCode = SubEmergencyTypeMap[incident.subType];
    } else if (incident.type in EmergencyTypes) {
      // Use main type code
      emergencyCode =
        EmergencyTypes[incident.type as keyof typeof EmergencyTypes];
    } else {
      // Default to General
      emergencyCode = 'G';
    }

    // Encode coordinates to geohash
    const geohash = encodeGeohash(incident.latitude, incident.longitude);

    // Use provided incident ID or generate one
    const incidentId = incident.incidentId || generateIncidentId();

    // Construct SMS message - MUST USE "SMS" PREFIX (not "SOS")
    // Backend accepts both "SMS" and "SOS" prefixes
    const kindCode = getSubTypeCode(incident.subTypeKey);
    const smsMessage = `SMS-${emergencyCode}-${geohash}-${incidentId}${kindCode ? '-' + kindCode : ''}`;

    // Validate message length - increased limit for better location accuracy
    // Standard SMS is 160 chars, but we can use up to 320 chars (concatenated SMS)
    if (smsMessage.length > 320) {
      throw new SMSEncodeError(
        `SMS message too long: ${smsMessage.length} characters. Maximum: 320`,
      );
    }

    return smsMessage;
  } catch (error) {
    if (error instanceof SMSEncodeError) {
      throw error;
    }
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new SMSEncodeError(`SMS encode failed: ${errorMessage}`);
  }
}

/**
 * Get all emergency types for offline use
 */
export const getOfflineEmergencyTypes = () => {
  return [
    {
      id: 'medical',
      title: 'Medical',
      subtitle: 'Ambulance',
      backendType: 'Medical',
      color: '#DC2626',
    },
    {
      id: 'police',
      title: 'Police',
      subtitle: 'Security',
      backendType: 'Police',
      color: '#2563EB',
    },
    {
      id: 'fire',
      title: 'Fire',
      subtitle: 'Rescue',
      backendType: 'Fire',
      color: '#EA580C',
    },
    {
      id: 'guardian',
      title: 'Guardian',
      subtitle: 'Community',
      backendType: 'General',
      color: '#7C3AED',
    },
    {
      id: 'disaster',
      title: 'Disaster',
      subtitle: 'Flood/Quake',
      backendType: 'NaturalDisaster',
      color: '#059669',
    },
    {
      id: 'safety',
      title: 'Safety',
      subtitle: 'Harassment',
      backendType: 'General',
      color: '#DB2777',
    },
  ];
};

export function getEmergencyNumber(type: string): string {
  // Fallback to your emergency data or create mapping
  const emergencyNumbers = {
    medical: '102',
    police: '100',
    fire: '101',
    guardian: '112',
    disaster: '1144',
    safety: '1098',
  };

  return emergencyNumbers[type as keyof typeof emergencyNumbers] || '112';
}

export function getForwardingReceiver(): string | null {
  // Keep the full process.env.EXPO_PUBLIC_... name here: Expo only inlines it when written like this.
  // Returns null when the gateway number is missing or not a phone number.
  return normalizeReceiver(process.env.EXPO_PUBLIC_SMS_FORWARDING_RECEIVER);
}
