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

export type ActiveReporterReport = {
    reference: string;
    type: string;
    status: 'active' | 'in_progress';
};

export type ReporterActivityEntry = {
    reference: string;
    type: string;
    sub_type: string | null;
    status: 'active' | 'in_progress' | 'resolved' | 'cancelled';
    created_at: string;
    closed_at: string | null;
    resolution_source?: 'reporter' | 'responder' | null;
    reply_minutes: number | null;
};

export type ReporterAlert = {
    id: string;
    reference: string;
    type: string;
    status: ReporterActivityEntry['status'];
    kind: 'received' | 'accepted' | 'arrived' | 'closed';
    occurred_at: string;
};

export type ReporterActivity = {
    reports_this_year: number;
    average_reply_minutes: number | null;
    days_since_last_report: number | null;
    guardians_met: number;
    neighbours_helped: number;
    week: { reports: number; replies: number }[];
    recent: ReporterActivityEntry[];
};

export type DispatchPreview = {
    guardians_nearby: number;
    radius_km: number;
    estimated_reply_min: number | null;
};

export class SOSService {
    static getDispatchPreview(type: string, fix: SOSFix) {
        return ApiClient.post<DispatchPreview>(API_ENDPOINTS.SOS.DISPATCH_PREVIEW, {
            type, lat: fix.latitude, lng: fix.longitude,
        }, SOS_STATUS_REQUEST_OPTIONS);
    }

    static getActivity() {
        return ApiClient.get<ReporterActivity>(API_ENDPOINTS.SOS.ACTIVITY, undefined, SOS_STATUS_REQUEST_OPTIONS);
    }

    static async getAlerts(): Promise<ReporterAlert[]> {
        const result = await ApiClient.get<{ alerts: ReporterAlert[] }>(
            API_ENDPOINTS.SOS.ALERTS, undefined, SOS_STATUS_REQUEST_OPTIONS,
        );
        return result.alerts;
    }

    static async getActiveReport(): Promise<ActiveReporterReport | null> {
        const result = await ApiClient.get<{ report: ActiveReporterReport | null }>(
            API_ENDPOINTS.SOS.ACTIVE, undefined, SOS_STATUS_REQUEST_OPTIONS,
        );
        return result.report;
    }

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
        requestId?: string;
        subType?: string;
        description?: string;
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
        if (args.requestId) {
            request.request_id = args.requestId;
        }
        if (args.subType) {
            request.sub_type = args.subType;
        }
        if (args.description) request.description = args.description;
        return request;
    }

    static getResponderContact(reference: string) {
        return ApiClient.get<{ phone: string }>('/sos/' + encodeURIComponent(reference) + '/responder-contact',
            undefined, SOS_STATUS_REQUEST_OPTIONS);
    }

    static async markSafe(reference: string): Promise<{ reference: string; status: string }> {
        return ApiClient.post(
            API_ENDPOINTS.SOS.SAFE(reference),
            undefined,
            { ...SOS_REQUEST_OPTIONS, retries: 0 },
        );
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

}

export default SOSService;
