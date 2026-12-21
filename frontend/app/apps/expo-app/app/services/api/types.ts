import type { ApplicationDocumentRequest } from '../applicationDocuments';
/**
 * API Response Types
 * TypeScript types matching backend FastAPI models
 */

// Common API Response
export interface ApiResponse<T = any> {
    data?: T;
    error?: string;
    message?: string;
    request_id?: string;
}

// Pagination
export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    page_size: number;
    pages: number;
}

// User Types
export interface User {
    id: number;
    // Fields the backend actually returns from /users/profile
    name?: string;
    phone_number?: string;
    age?: number;
    email?: string;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    blood_group?: string | null;
    medical_allergies?: string | null;
    medical_conditions?: string | null;
    role: 'citizen' | 'guardian' | 'dispatcher' | 'admin';
    is_verified: boolean;
    photo_url?: string;
    created_at: string;
    updated_at?: string;
}

// Multi-step Registration Types
export interface PhoneCodeReceipt {
    challenge_id: string;
    retry_after_seconds: number;
    expires_in_seconds: number;
}

export interface RegisterStep1Request {
    phone_number: string;
    otp: number;
    challenge_id?: string;
}

export interface RegisterStep1Response {
    message: string;
    session_id: string;
    session_expires_at?: string;
    next_step: number;
}

export interface RegisterStep2Request {
    session_id: string;
    name: string;
    age: number;
    email: string;
    nid?: string;
}

export interface RegisterStep2Response {
    message: string;
    session_id: string;
    next_step: number;
}

export interface RegisterStep3Response {
    message: string;
    access_token: string;
    token_type: string;
    user: UserProfile;
}

export interface UserProfile {
    id: number;
    name: string;
    email: string;
    phone_number: string;
    age: number;
    role: string;
    is_verified: boolean;
    created_at: string;
    user_photo?: string;
    citizenship_front?: string;
    citizenship_back?: string;
    nid?: string;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    blood_group?: string | null;
    medical_allergies?: string | null;
    medical_conditions?: string | null;
}

export type CitizenVerificationStatus = 'pending' | 'verified' | 'rejected';

// Location Types
export interface Location {
    latitude: number;
    longitude: number;
    address?: string;
    accuracy?: number;
}

// SOS Types
export interface SOS {
    id: number;
    user_id: number;
    emergency_type: 'medical' | 'fire' | 'crime' | 'accident' | 'disaster' | 'other';
    description?: string;
    location: Location;
    status: 'active' | 'dispatched' | 'resolved' | 'cancelled';
    priority: 'low' | 'medium' | 'high' | 'critical';
    created_at: string;
    updated_at?: string;
}

// Body of POST /sos. type is the incident type name the backend accepts
// (Medical, Police, Fire, General, Natural Disaster, Accident).
export interface CreateSOSRequest {
    type: string;
    lat: number;
    lng: number;
    device_id: string;
    // How good the position is; the server turns these into a confidence level and a search radius.
    accuracy_m?: number; // GPS accuracy in metres, left out when the phone did not say
    age_s?: number; // seconds since the position was taken
    request_id?: string; // one per press; a retry sends the same id so the alert is stored once
    sub_type?: string; // the more exact kind the person picked, for example cardiac_arrest; optional
    description?: string;
}

// What POST /sos answers with.
export interface CreateSOSResponse {
    status: string;
    incident_id: string;
    database_id: number;
    guardians_notified: number;
}

// What GET /sos/{reference}/status answers with. The guardian is null until one accepts.
export interface SOSStatusGuardian {
    name: string | null;
    certificate_type: string | null;
    verified?: boolean;
    vehicle?: string | null;
    vehicle_plate?: string | null;
    assignment_reason?: string | null;
    can_call?: boolean;
    stage: string | null;
    estimated_arrival_min: number | null;
    distance_km?: number | null; // rounded, only while the guardian is on the way
    position_age_s?: number | null;
    latitude?: number | null; // only for the incident's own reporter, only while the guardian is on the way
    longitude?: number | null;
    minutes_away?: number | null; // straight-line distance at an assumed speed, not a route
    route?: { points: [number, number][]; distance_m: number; minutes: number } | null; // road path, only for the incident's own reporter while the guardian is on the way
}

export interface SOSStatusResponse {
    reference: string;
    type: string;
    status: string;
    created_at: string | null;
    updated_at: string | null;
    latitude?: number | null; // the alert's position, only for its own reporter
    longitude?: number | null;
    location_confidence?: string | null;
    search_radius_m?: number | null;
    severity_level?: string | null;
    guardian: SOSStatusGuardian | null;
}

export interface UpdateLocationRequest {
    location: Location;
}

// Guardian Types
export interface Guardian {
    id: number;
    user_id: number;
    specialization?: string;
    availability: boolean;
    current_location?: Location;
    verification_status: 'pending' | 'approved' | 'rejected';
    certification_url?: string;
    created_at: string;
    updated_at?: string;
}

export interface RegisterGuardianRequest {
    specialization?: string;
    certification?: File | string;
}

// What GET /guardians/profile answers with for the signed-in guardian.
export type GuardianAlertRadius = 1 | 2 | 5;

export type GuardianResponseDetails = {
    vehicle: string;
    plate: string;
    share_phone: boolean;
    can_share_phone: boolean;
};

export interface GuardianProfile {
    application_status?: 'pending_approval' | 'approved' | 'rejected';
    rejection_reason?: string | null;
    zone?: string | null;
    alert_radius_km?: GuardianAlertRadius | null;
    average_reply_minutes_30d?: number | null;
    document_request?: ApplicationDocumentRequest | null;
    id: number;
    certificate_type: string;
    is_available: boolean;
    is_approved: boolean;
    total_responses: number;
    successful_responses: number;
    created_at: string;
}

// One entry of GET /dispatch/incidents/active (more location fields may follow).
export interface ActiveIncident {
    id: number;
    external_id: string;
    type: string;
    latitude: number;
    longitude: number;
    source: string;
    creator: string | null;
    created_at: string;
    severity_score?: number | null; // set by the server; older servers omit these
    severity_level?: string | null; // critical, high, medium or low
    escalated?: boolean;
    [key: string]: unknown;
}

export type GuardianResponseType = 'ACCEPTED' | 'DECLINED' | 'ARRIVED' | 'COMPLETED';

export interface GuardianRespondResult {
    message: string;
    response_id: number;
    incident_id: number;
    estimated_arrival: number | null;
}

// GET /guardians/my-alert
export interface GuardianCurrentAlert {
    id: number;
    external_id: string;
    type: string;
    latitude: number;
    longitude: number;
    creator: string | null;
    created_at: string;
    stage: 'ACCEPTED' | 'ARRIVED';
    estimated_arrival_min: number | null;
    route?: { points: [number, number][]; distance_m: number; minutes: number } | null; // road path from the guardian to the alert, only while on the way
}

export interface GuardianMyAlertResult {
    alert: GuardianCurrentAlert | null;
}

// SMS Types
export interface EmergencySMS {
    id: string;
    phone: string;
    message: string;
    emergency_type?: string;
    location?: Location;
    status: 'received' | 'decoded' | 'dispatched' | 'failed';
    created_at: string;
}

export interface SendEmergencySMSRequest {
    phone: string;
    message: string;
    location?: Location;
}

// Incident Types
export interface Incident {
    id: number;
    source_type: 'sos' | 'sms' | 'manual';
    source_id?: number;
    emergency_type: string;
    description?: string;
    location: Location;
    status: string;
    priority: string;
    assigned_guardian_id?: number;
    created_at: string;
    updated_at?: string;
}

// Dashboard Types
export interface DashboardStats {
    active_incidents: number;
    available_guardians: number;
    total_sos_today: number;
    total_sms_today: number;
    response_time_avg: number;
}

// Error Types
export interface ApiError {
    error: string;
    message: string;
    detail?: any;
    request_id?: string;
}
