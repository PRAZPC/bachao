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

// Debug: Log the API configuration
console.log('=== API Configuration ===');
console.log('Base URL:', API_CONFIG.BASE_URL);
console.log('Full URL:', API_CONFIG.FULL_URL);
console.log('========================');

export const API_ENDPOINTS = {
  // Health
  HEALTH: '/health',

  // Authentication
  AUTH: {
    LOGIN: '/users/login',
    REGISTER: '/users/register',
    VERIFY_OTP: '/users/verify-otp',
    ME: '/users/profile',
    REFRESH: '/users/refresh',
  },

  // User Registration & Profile
  USERS: {
    REGISTER_STEP1: '/users/register/step1',
    REGISTER_STEP2: '/users/register/step2',
    REGISTER_STEP3: '/users/register/step3',
    LOGIN: '/users/login',
    PROFILE: '/users/profile',
    VERIFY_PHONE: '/users/verify-phone',
  },

  // SOS
  SOS: {
    CREATE: '/sos',
    GET: (id: number) => `/sos/${id}`,
    UPDATE_LOCATION: (id: number) => `/sos/${id}/location`,
    CANCEL: (id: number) => `/sos/${id}/cancel`,
    LIST: '/sos',
    // What happened to an alert; reference is the incident_id (UUID) that POST /sos returns.
    STATUS: (reference: string) => `/sos/${encodeURIComponent(reference)}/status`,
  },

  // Guardians
  ORGANIZATIONS: {
    REGISTER: '/organizations/register',
    MINE: '/organizations/mine',
    // The member side of an approved organization's emergency abilities.
    ABILITIES: '/organizations/mine/abilities',
    INCIDENTS: '/organizations/mine/incidents',
    INCIDENT_STATUS: (id: number) => `/organizations/incidents/${id}/status`,
    MEMBERS: (id: number) => `/organizations/${id}/members`,
    MEMBER: (id: number, userId: number) => `/organizations/${id}/members/${userId}`,
    MEMBER_ROLE: (id: number, userId: number) => `/organizations/${id}/members/${userId}/role`,
  },

  GUARDIANS: {
    LIST: '/guardians',
    REGISTER: '/guardians/register',
    UPDATE_LOCATION: '/guardians/location',
    GET: (id: number) => `/guardians/${id}`,
    APPROVE: (id: number) => `/guardians/${id}/approve`,
    // What the backend really has: the signed-in guardian's own profile, a response to an alert, availability.
    PROFILE: '/guardians/profile',
    RESPOND: (incidentId: number) => `/guardians/respond/${incidentId}`,
    AVAILABILITY: '/guardians/availability',
    MY_ALERT: '/guardians/my-alert',
  },

  // SMS
  SMS: {
    SEND: '/sms/emergency',
    STATUS: (id: string) => `/sms/${id}/status`,
    DECODE: '/sms/decode',
  },

  // Dispatcher
  DISPATCHER: {
    INCIDENTS: '/dispatch/incidents',
    ASSIGN: '/dispatch/assign',
    ACTIVE: '/dispatch/incidents/active',
  },

  // Dashboard
  DASHBOARD: {
    STATS: '/dashboard/stats',
    RECENT: '/dashboard/recent',
  },
} as const;

export default API_CONFIG;
