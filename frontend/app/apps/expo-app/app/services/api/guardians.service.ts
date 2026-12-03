/**
 * Guardians Service
 * Handles guardian registration and management
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type { RequestOptions } from './client';
import type {
    ActiveIncident,
    Guardian,
    GuardianMyAlertResult,
    GuardianProfile,
    GuardianRespondResult,
    GuardianResponseType,
    RegisterGuardianRequest,
    UpdateLocationRequest,
} from './types';

// A guardian action must not be sent twice: one attempt, a short timeout.
const GUARDIAN_ACTION_OPTIONS: RequestOptions = { timeoutMs: 10000, retries: 0 };

export class GuardiansService {
    /**
     * Get list of available guardians
     */
    static async getGuardians(params?: {
        availability?: boolean;
        specialization?: string;
        limit?: number;
        offset?: number;
    }): Promise<Guardian[]> {
        return ApiClient.get<Guardian[]>(API_ENDPOINTS.GUARDIANS.LIST, params);
    }

    /**
     * Get guardian by ID
     */
    static async getGuardian(id: number): Promise<Guardian> {
        return ApiClient.get<Guardian>(API_ENDPOINTS.GUARDIANS.GET(id));
    }

    /**
     * Register as a guardian
     */
    static async registerGuardian(data: RegisterGuardianRequest): Promise<Guardian> {
        // If certification is a file, use FormData
        if (data.certification instanceof File) {
            const formData = new FormData();
            formData.append('certification', data.certification);
            if (data.specialization) {
                formData.append('specialization', data.specialization);
            }
            return ApiClient.upload<Guardian>(API_ENDPOINTS.GUARDIANS.REGISTER, formData);
        }

        // Otherwise, use JSON
        return ApiClient.post<Guardian>(API_ENDPOINTS.GUARDIANS.REGISTER, data);
    }

    /**
     * Apply to become a guardian (multipart: certificate_type and certificate_photo). Sent once.
     */
    static async register(form: FormData): Promise<{ guardian_id: number; status: string }> {
        return ApiClient.upload(API_ENDPOINTS.GUARDIANS.REGISTER, form, { timeoutMs: 30000, retries: 0 });
    }

    /**
     * Update guardian location
     */
    static async updateLocation(location: UpdateLocationRequest): Promise<Guardian> {
        return ApiClient.patch<Guardian>(
            API_ENDPOINTS.GUARDIANS.UPDATE_LOCATION,
            location
        );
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
    static async sendLocation(latitude: number, longitude: number): Promise<{ message: string }> {
        return ApiClient.postForm(
            API_ENDPOINTS.GUARDIANS.UPDATE_LOCATION,
            { latitude, longitude },
            GUARDIAN_ACTION_OPTIONS,
        );
    }

    /**
     * Approve guardian (admin only)
     */
    static async approveGuardian(id: number): Promise<Guardian> {
        return ApiClient.post<Guardian>(API_ENDPOINTS.GUARDIANS.APPROVE(id));
    }
}

export default GuardiansService;
