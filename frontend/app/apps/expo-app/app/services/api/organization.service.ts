/**
 * Organizations Service
 * Organization applications and the signed-in user's organization
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';

export interface OrganizationRegisterResult {
    message: string;
    organization_id: number;
    stage: string;
}

export interface OrganizationMember {
    user_id: number;
    name: string | null;
    phone_number: string | null;
    role: 'owner' | 'member';
}

export interface MyOrganization {
    id: number;
    name: string;
    organization_type: string;
    stage: 'submitted' | 'verified' | 'meeting_scheduled' | 'terms_agreed' | 'approved' | 'rejected';
    is_owner: boolean;
    created_at: string | null;
    rejection_reason?: string;
    meeting_at?: string;
    meeting_details?: string;
    needs?: string;
    agreed_terms?: string;
    members?: OrganizationMember[];
}

export class OrganizationsService {
    static async register(form: FormData): Promise<OrganizationRegisterResult> {
        return ApiClient.upload(API_ENDPOINTS.ORGANIZATIONS.REGISTER, form, { timeoutMs: 30000, retries: 0 });
    }

    /**
     * The signed-in user's organization (as owner or active member), or null
     */
    static async getMine(): Promise<{ organization: MyOrganization | null }> {
        return ApiClient.get<{ organization: MyOrganization | null }>(API_ENDPOINTS.ORGANIZATIONS.MINE);
    }
}
