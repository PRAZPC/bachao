/**
 * SOS Service
 * Handles emergency SOS operations
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type { RequestOptions } from './client';
import type { SOSFix } from '../locationService';
import type {
    CreateSOSRequest,
    CreateSOSResponse,
    SOS,
    SOSStatusResponse,
    UpdateLocationRequest,
} from './types';

// An SOS must fail fast: a short timeout, one retry, and a 401 must never send the
// person to the sign-up screen in the middle of an emergency (the caller falls back to SMS).
export const SOS_REQUEST_OPTIONS: RequestOptions = {
    timeoutMs: 8000,
    retries: 1,
    retryDelayMs: 500,
    skipUnauthorizedRedirect: true,
};

// Status checks run in the background after an SOS was sent: a short timeout, no retry
// (the next check follows in seconds), and a 401 must never redirect the person.
export const SOS_STATUS_REQUEST_OPTIONS: RequestOptions = {
    timeoutMs: 5000,
    retries: 0,
    skipUnauthorizedRedirect: true,
};

// Upper limits so an old or poor fix is still accepted by the server.
const MAX_REPORTED_AGE_S = 24 * 60 * 60;
const MAX_REPORTED_ACCURACY_M = 100000;

export class SOSService {
    /**
     * Create new SOS emergency
     */
    static async createSOS(
        sosData: CreateSOSRequest,
        options?: RequestOptions,
    ): Promise<CreateSOSResponse> {
        return ApiClient.post<CreateSOSResponse>(
            API_ENDPOINTS.SOS.CREATE,
            sosData,
            { ...SOS_REQUEST_OPTIONS, ...options },
        );
    }

    /**
     * Build the request body from a real position: adds how accurate it was and how old it is.
     */
    static buildCreateRequest(args: {
        type: string;
        fix: SOSFix;
        deviceId: string;
        now?: number;
    }): CreateSOSRequest {
        const now = args.now ?? Date.now();
        const request: CreateSOSRequest = {
            type: args.type,
            lat: args.fix.latitude,
            lng: args.fix.longitude,
            device_id: args.deviceId,
            age_s: Math.min(
                MAX_REPORTED_AGE_S,
                Math.max(0, Math.round((now - args.fix.timestamp) / 1000)),
            ),
        };
        if (args.fix.accuracyM !== null && isFinite(args.fix.accuracyM)) {
            request.accuracy_m = Math.min(
                MAX_REPORTED_ACCURACY_M,
                Math.max(1, Math.round(args.fix.accuracyM)),
            );
        }
        return request;
    }

    /**
     * What happened to an alert. reference is the incident_id (UUID) from createSOS.
     * Only the person who sent it (or staff) can read it; anyone else gets 404.
     */
    static async getStatus(reference: string): Promise<SOSStatusResponse> {
        return ApiClient.get<SOSStatusResponse>(
            API_ENDPOINTS.SOS.STATUS(reference),
            undefined,
            SOS_STATUS_REQUEST_OPTIONS,
        );
    }

    /**
     * Get SOS by ID
     */
    static async getSOS(id: number): Promise<SOS> {
        return ApiClient.get<SOS>(API_ENDPOINTS.SOS.GET(id));
    }

    /**
     * Update SOS location
     */
    static async updateSOSLocation(
        id: number,
        location: UpdateLocationRequest
    ): Promise<SOS> {
        return ApiClient.patch<SOS>(API_ENDPOINTS.SOS.UPDATE_LOCATION(id), location);
    }

    /**
     * Cancel SOS
     */
    static async cancelSOS(id: number): Promise<SOS> {
        return ApiClient.post<SOS>(API_ENDPOINTS.SOS.CANCEL(id));
    }

    /**
     * List user's SOS incidents
     */
    static async listSOS(params?: {
        status?: SOS['status'];
        limit?: number;
        offset?: number;
    }): Promise<SOS[]> {
        return ApiClient.get<SOS[]>(API_ENDPOINTS.SOS.LIST, params);
    }
}

export default SOSService;
