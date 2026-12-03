/**
 * SOS Service
 * Handles emergency SOS operations
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type {
    CreateSOSRequest,
    CreateSOSResponse,
    SOS,
    UpdateLocationRequest,
} from './types';

export class SOSService {
    /**
     * Create new SOS emergency
     */
    static async createSOS(sosData: CreateSOSRequest): Promise<CreateSOSResponse> {
        return ApiClient.post<CreateSOSResponse>(API_ENDPOINTS.SOS.CREATE, sosData);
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
