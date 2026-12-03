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
    phone: string;
    full_name?: string;
    // Fields the backend actually returns from /users/profile
    name?: string;
    phone_number?: string;
    age?: number;
    email?: string;
    role: 'citizen' | 'guardian' | 'dispatcher' | 'admin';
    is_verified: boolean;
    photo_url?: string;
    created_at: string;
    updated_at?: string;
}

export interface LoginRequest {
    phone: string;
    password: string;
}

export interface RegisterRequest {
    phone: string;
    password: string;
    full_name?: string;
    email?: string;
}

export interface AuthResponse {
    access_token: string;
    token_type: string;
    user: User;
}

export interface VerifyOTPRequest {
    phone: string;
    otp: string;
}

// Multi-step Registration Types
export interface RegisterStep1Request {
    phone_number: string;
    otp: number;
}

export interface RegisterStep1Response {
    message: string;
    session_id: string;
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
    stage: string | null;
    estimated_arrival_min: number | null;
}

export interface SOSStatusResponse {
    reference: string;
    type: string;
    status: string;
    created_at: string | null;
    updated_at: string | null;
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
