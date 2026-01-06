/**
 * Guardians Service
 * Handles guardian registration and management
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type { Guardian, RegisterGuardianRequest, UpdateLocationRequest } from './types';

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
     * Update guardian location
     */
    static async updateLocation(location: UpdateLocationRequest): Promise<Guardian> {
        return ApiClient.patch<Guardian>(
            API_ENDPOINTS.GUARDIANS.UPDATE_LOCATION,
            location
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
