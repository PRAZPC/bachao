import type { GuardianAlertRadius } from './types';
/**
 * Guardians Service
 * Handles guardian registration and management
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient, { ApiClientError } from './client';
import type { RequestOptions } from './client';
import type {
    ActiveIncident,
    Guardian,
    GuardianMyAlertResult,
    GuardianProfile,
    GuardianRespondResult,
    GuardianResponseType,
    GuardianResponseDetails,
    RegisterGuardianRequest,
    UpdateLocationRequest,
} from './types';

// A guardian action must not be sent twice: one attempt, a short timeout.
const GUARDIAN_ACTION_OPTIONS: RequestOptions = { timeoutMs: 10000, retries: 0 };

export class GuardiansService {
    /**
     * Apply to become a guardian (multipart: certificate_type and certificate_photo). Sent once.
     */
    static async register(form: FormData): Promise<{ guardian_id: number; status: string }> {
        return ApiClient.upload(API_ENDPOINTS.GUARDIANS.REGISTER, form, { timeoutMs: 30000, retries: 0 });
    }

    /**
     * The signed-in user's own guardian profile. 404 means the user is not a guardian.
     */
    static async getMyProfile(): Promise<GuardianProfile> {
        return ApiClient.get<GuardianProfile>(API_ENDPOINTS.GUARDIANS.PROFILE, undefined, {
            timeoutMs: 8000,
            retries: 0,
            skipUnauthorizedRedirect: true,
        });
    }

    /** A missing guardian application is different from a failed status check. */
    static async findMyProfile(): Promise<GuardianProfile | null> {
        try {
            return await GuardiansService.getMyProfile();
        } catch (error) {
            if (error instanceof ApiClientError && error.statusCode === 404) return null;
            throw error;
        }
    }

    static async getNearbyCount(latitude: number, longitude: number): Promise<{ count: number; radius_km: number }> {
        return ApiClient.post(API_ENDPOINTS.GUARDIANS.NEARBY_COUNT, { latitude, longitude }, {
            timeoutMs: 8000,
            retries: 0,
        });
    }

    /**
     * Open alerts a guardian can answer (GET /dispatch/incidents/active).
     */
    static async getActiveIncidents(): Promise<ActiveIncident[]> {
        return ApiClient.get<ActiveIncident[]>(API_ENDPOINTS.DISPATCHER.ACTIVE, undefined, {
            timeoutMs: 8000,
            retries: 0,
        });
    }

    /**
     * The alert this guardian is working on, so it survives a reload.
     */
    static getAlertPreview() {
        return ApiClient.get<{
            state: 'off_duty' | 'location_needed' | 'ready' | 'assigned';
            count: number;
            alert: { id: number; type: string; sub_type?: string | null; created_at: string; distance_km: number | null } | null;
        }>('/guardians/alert-preview', undefined, { timeoutMs: 8000, retries: 0 });
    }

    static async getMyAlert(): Promise<GuardianMyAlertResult> {
        return ApiClient.get<GuardianMyAlertResult>(API_ENDPOINTS.GUARDIANS.MY_ALERT, undefined, {
            timeoutMs: 8000,
            retries: 0,
        });
    }

    /**
     * Answer an alert. estimatedArrival is in minutes and only used for ACCEPTED.
     */
    static async respond(
        incidentId: number,
        responseType: GuardianResponseType,
        estimatedArrival?: number,
    ): Promise<GuardianRespondResult> {
        const form: Record<string, any> = { response_type: responseType };
        if (estimatedArrival !== undefined) form.estimated_arrival = estimatedArrival;
        return ApiClient.postForm<GuardianRespondResult>(
            API_ENDPOINTS.GUARDIANS.RESPOND(incidentId),
            form,
            GUARDIAN_ACTION_OPTIONS,
        );
    }

    static getResponseDetails(incidentId: number) {
        return ApiClient.get<GuardianResponseDetails>('/guardians/response-details/' + incidentId, undefined, GUARDIAN_ACTION_OPTIONS);
    }

    static saveResponseDetails(incidentId: number, details: Omit<GuardianResponseDetails, 'can_share_phone'>) {
        return ApiClient.put<GuardianResponseDetails>('/guardians/response-details/' + incidentId, details, GUARDIAN_ACTION_OPTIONS);
    }

    static setAlertRadius(radius: GuardianAlertRadius | null) {
        return ApiClient.put<{ alert_radius_km: GuardianAlertRadius | null }>(
            API_ENDPOINTS.GUARDIANS.ALERT_RADIUS, { radius_km: radius },
        );
    }

    static async setAvailability(isAvailable: boolean): Promise<{ message: string; is_available: boolean }> {
        return ApiClient.postForm(
            API_ENDPOINTS.GUARDIANS.AVAILABILITY,
            { is_available: isAvailable },
            GUARDIAN_ACTION_OPTIONS,
        );
    }

    /**
     * Tell the server where the guardian is now (the form route; updateLocation above is a stale PATCH).
     */
    static async sendLocation(latitude: number, longitude: number): Promise<{ message: string; next_update_in_s?: number | null }> {
        return ApiClient.postForm(
            API_ENDPOINTS.GUARDIANS.UPDATE_LOCATION,
            { latitude, longitude },
            GUARDIAN_ACTION_OPTIONS,
        );
    }

}

export default GuardiansService;
