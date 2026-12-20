import type { ApplicationDocumentRequest } from '../applicationDocuments';
/**
 * Volunteers Service
 * Volunteer applications and the signed-in user's application
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';

export interface VolunteerRegisterResult {
    message: string;
    volunteer_id: number;
    stage: string;
}

export interface MyVolunteerApplication {
    document_request?: ApplicationDocumentRequest | null;
    id: number;
    stage: 'submitted' | 'verified' | 'approved' | 'rejected';
    license_number: string;
    specialization: string;
    years_of_experience?: string | null;
    organization_name?: string | null;
    created_at: string | null;
    rejection_reason?: string;
}

export class VolunteersService {
    static async register(form: FormData): Promise<VolunteerRegisterResult> {
        return ApiClient.upload(API_ENDPOINTS.VOLUNTEERS.REGISTER, form, { timeoutMs: 60000, retries: 0 });
    }

    /**
     * The signed-in user's latest volunteer application, or null
     */
    static async getMine(): Promise<{ volunteer: MyVolunteerApplication | null }> {
        return ApiClient.get<{ volunteer: MyVolunteerApplication | null }>(API_ENDPOINTS.VOLUNTEERS.MINE);
    }
}
