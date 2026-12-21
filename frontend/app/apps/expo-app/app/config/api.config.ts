/**
 * API Configuration
 * Central configuration for backend API communication
 */

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';
const API_PREFIX = process.env.EXPO_PUBLIC_API_PREFIX || '/api';
const WS_URL = process.env.EXPO_PUBLIC_WS_URL || 'ws://localhost:8000';

export const API_CONFIG = {
  BASE_URL: API_URL,
  API_PREFIX: API_PREFIX,
  FULL_URL: `${API_URL}${API_PREFIX}`,
  WS_URL: WS_URL,
  TIMEOUT: 30000, // 30 seconds
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000, // 1 second
} as const;

export const API_ENDPOINTS = {
  // Health
  HEALTH: '/health',
  DIRECTIONS: '/directions',

  // User Registration & Profile
  USERS: {
    REGISTER_STEP1: '/users/register/step1',
    REGISTER_STEP2: '/users/register/step2',
    REGISTER_STEP3: '/users/register/step3',
    LOGIN: '/users/login',
    PROFILE: '/users/profile',
    MEDICAL_ID: '/users/profile/medical-id',
    CONTACTS: '/users/profile/contacts',
    CONTACT: (id: string) => `/users/profile/contacts/${encodeURIComponent(id)}`,
    VERIFY_PHONE: '/users/verify-phone',
    PHONE_CODE: '/users/phone-code',
  },

  // SOS
  SMS_RECEIPT: '/sms/receipt',
  SOS: {
    ACTIVITY: '/sos/activity',
    ALERTS: '/sos/alerts',
    CREATE: '/sos',
    ACTIVE: '/sos/active',
    DISPATCH_PREVIEW: '/sos/dispatch-preview',
    // What happened to an alert; reference is the incident_id (UUID) that POST /sos returns.
    STATUS: (reference: string) => `/sos/${encodeURIComponent(reference)}/status`,
    SAFE: (reference: string) => `/sos/${encodeURIComponent(reference)}/safe`,
  },

  // Organizations
  ORGANIZATIONS: {
    REGISTER: '/organizations/register',
    MINE: '/organizations/mine',
    // The member side of an approved organization's emergency abilities.
    ABILITIES: '/organizations/mine/abilities',
    INCIDENTS: '/organizations/mine/incidents',
    INCIDENT_STATUS: (id: number) => `/organizations/incidents/${id}/status`,
    DETAILS: (id: number) => `/organizations/${id}/details`,
    MEMBERSHIP: (id: number) => `/organizations/${id}/membership`,
    MEMBERS: (id: number) => `/organizations/${id}/members`,
    MEMBER: (id: number, userId: number) => `/organizations/${id}/members/${userId}`,
    MEMBER_ROLE: (id: number, userId: number) => `/organizations/${id}/members/${userId}/role`,
  },

  // Volunteers
  VOLUNTEERS: {
    REGISTER: '/volunteers/register',
    MINE: '/volunteers/mine',
  },

  // Guardians
  GUARDIANS: {
    NEARBY_COUNT: '/guardians/nearby-count',
    REGISTER: '/guardians/register',
    UPDATE_LOCATION: '/guardians/location',
    // What the backend really has: the signed-in guardian's own profile, a response to an alert, availability.
    PROFILE: '/guardians/profile',
    RESPOND: (incidentId: number) => `/guardians/respond/${incidentId}`,
    AVAILABILITY: '/guardians/availability',
    ALERT_RADIUS: '/guardians/alert-radius',
    MY_ALERT: '/guardians/my-alert',
  },

  // Dispatcher
  DISPATCHER: {
    INCIDENTS: '/dispatch/incidents',
    ACTIVE: '/dispatch/incidents/active',
  },

} as const;

export default API_CONFIG;
