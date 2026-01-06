/**
 * SMS Service
 * Handles SMS-based emergency reporting
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type { EmergencySMS, SendEmergencySMSRequest } from './types';

export class SMSService {
    /**
     * Send emergency SMS
     */
    static async sendEmergencySMS(data: SendEmergencySMSRequest): Promise<EmergencySMS> {
        return ApiClient.post<EmergencySMS>(API_ENDPOINTS.SMS.SEND, data);
    }

    /**
     * Get SMS status
     */
    static async getSMSStatus(id: string): Promise<EmergencySMS> {
        return ApiClient.get<EmergencySMS>(API_ENDPOINTS.SMS.STATUS(id));
    }

    /**
     * Decode SMS message
     */
    static async decodeSMS(message: string): Promise<{
        emergency_type?: string;
        location?: { latitude: number; longitude: number };
        decoded: boolean;
    }> {
        return ApiClient.post(API_ENDPOINTS.SMS.DECODE, { message });
    }
}

export default SMSService;
