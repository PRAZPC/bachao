import type { ApplicationDocumentRequest } from '../applicationDocuments';
/**
 * Organizations Service
 * Organization applications and the signed-in user's organization
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import { appendImage } from '../registrationDraft';

export interface OrganizationRegisterResult {
    message: string;
    organization_id: number;
    stage: string;
}

export interface OrganizationMember {
    user_id: number;
    name: string | null;
    phone_number: string | null;
    role: string; // owner, member, or any role staff add
}

export interface MyOrganization {
    document_request?: ApplicationDocumentRequest | null;
    id: number;
    name: string;
    organization_type: string;
    zone?: string | null;
    contact_phone?: string | null;
    stage: 'submitted' | 'verified' | 'meeting_scheduled' | 'terms_agreed' | 'approved' | 'rejected';
    is_owner: boolean;
    created_at: string | null;
    rejection_reason?: string;
    meeting_at?: string;
    meeting_details?: string;
    needs?: string;
    agreed_terms?: string;
    members?: OrganizationMember[];
    can_manage_members?: boolean; // only sent once the organization is approved
    assignable_roles?: string[]; // only sent to people who may manage members
}

export type OrganizationAccount = Pick<MyOrganization, 'id' | 'name' | 'stage' | 'is_owner'> & {
    member_role?: string | null;
};

export interface OrganizationInvitation {
    id: number;
    organization_id: number;
    name: string;
}

export interface MyOrganizationResult {
    organization: MyOrganization | null;
    accounts?: OrganizationAccount[];
    can_apply?: boolean;
    invitations?: OrganizationInvitation[];
}

export interface OrganizationAbilities {
    organization: { id: number; name: string } | null;
    can_receive_alerts: boolean;
    can_view_details: boolean;
    can_update_status: boolean;
    allowed_statuses: string[];
    incident_types: string[];
}

export interface OrganizationIncident {
    id: number;
    external_id: string;
    type: string;
    sub_type?: string | null;
    status: string;
    latitude: number;
    longitude: number;
    location_confidence: string | null;
    search_radius_m: number | null;
    created_at: string | null;
    description?: string | null;
    reported_by?: string | null;
}

export interface OrganizationIncidentList {
    organization: { id: number; name: string };
    incidents: OrganizationIncident[];
    closed_incidents?: OrganizationIncident[];
    active_count?: number;
    handled_count?: number;
}

export class OrganizationsService {
    static async register(form: FormData): Promise<OrganizationRegisterResult> {
        return ApiClient.upload(API_ENDPOINTS.ORGANIZATIONS.REGISTER, form, { timeoutMs: 30000, retries: 0 });
    }

    /**
     * The signed-in user's organization (as owner or active member), or null
     */
    static async getMine(organizationId?: number | string, includeAccounts?: boolean): Promise<MyOrganizationResult> {
        return ApiClient.get<MyOrganizationResult>(API_ENDPOINTS.ORGANIZATIONS.MINE,
            { organization_id: organizationId, include_accounts: includeAccounts || undefined });
    }

    /**
     * What the signed-in member may do in an emergency (alerts, status changes)
     */
    static async getAbilities(organizationId?: number | string): Promise<OrganizationAbilities> {
        return ApiClient.get<OrganizationAbilities>(API_ENDPOINTS.ORGANIZATIONS.ABILITIES, { organization_id: organizationId }, {
            timeoutMs: 8000,
            retries: 0,
            skipUnauthorizedRedirect: true,
        });
    }

    /**
     * Active incidents the member's organization may see
     */
    static async getIncidents(organizationId?: number | string, includeClosed = false): Promise<OrganizationIncidentList> {
        return ApiClient.get<OrganizationIncidentList>(API_ENDPOINTS.ORGANIZATIONS.INCIDENTS, { organization_id: organizationId, include_closed: includeClosed || undefined }, {
            timeoutMs: 8000,
            retries: 0,
        });
    }

    /**
     * Set an incident's status (in_progress, resolved or cancelled, as far as the organization may)
     */
    static async setIncidentStatus(incidentId: number, status: string, organizationId?: number | string): Promise<{ incident_id: number; status: string }> {
        return ApiClient.postForm<{ incident_id: number; status: string }>(
            API_ENDPOINTS.ORGANIZATIONS.INCIDENT_STATUS(incidentId) + (organizationId === undefined
                ? '' : '?organization_id=' + encodeURIComponent(organizationId)),
            { status },
            { timeoutMs: 10000, retries: 0 },
        );
    }

    static getLogo(id: number) {
        return ApiClient.get<{ logo: string | null }>('/organizations/' + id + '/logo', undefined, { retries: 0 });
    }

    static async setLogo(id: number, uri: string) {
        const form = new FormData();
        await appendImage(form, 'image', uri, 'organization-logo');
        return ApiClient.upload<{ logo: string | null }>('/organizations/' + id + '/logo', form, { retries: 0 });
    }

    static saveDetails(id: number, details: { name: string; zone: string; contact_phone: string }) {
        return ApiClient.put<Pick<MyOrganization, 'name' | 'zone' | 'contact_phone'> & { organization_id: number }>(
            API_ENDPOINTS.ORGANIZATIONS.DETAILS(id), details,
        );
    }

    static leave(id: number) {
        return ApiClient.delete<{ organization_id: number }>(API_ENDPOINTS.ORGANIZATIONS.MEMBERSHIP(id));
    }

    /**
     * Add a registered user to the organization by phone number
     */
    static inviteMember(id: number, phoneNumber: string) {
        return ApiClient.postForm<{ id: number }>('/organizations/' + id + '/invitations', { phone_number: phoneNumber }, { retries: 0 });
    }

    static respondToInvitation(id: number, decision: 'accepted' | 'declined') {
        return ApiClient.post<{ organization_id: number; status: typeof decision }>(
            '/organizations/invitations/' + id + '/response', { decision }, { retries: 0 },
        );
    }

    static async addMember(organizationId: number, phoneNumber: string): Promise<{ message: string; user_id: number }> {
        return ApiClient.postForm<{ message: string; user_id: number }>(
            API_ENDPOINTS.ORGANIZATIONS.MEMBERS(organizationId),
            { phone_number: phoneNumber },
            { timeoutMs: 10000, retries: 0 },
        );
    }

    /**
     * Change a member's role (the owner's role cannot change)
     */
    static async setMemberRole(organizationId: number, userId: number, role: string): Promise<{ message: string; role: string }> {
        return ApiClient.postForm<{ message: string; role: string }>(
            API_ENDPOINTS.ORGANIZATIONS.MEMBER_ROLE(organizationId, userId),
            { role },
            { timeoutMs: 10000, retries: 0 },
        );
    }

    /**
     * Remove a member (the owner cannot be removed)
     */
    static async removeMember(organizationId: number, userId: number): Promise<{ message: string }> {
        return ApiClient.delete<{ message: string }>(API_ENDPOINTS.ORGANIZATIONS.MEMBER(organizationId, userId));
    }
}
