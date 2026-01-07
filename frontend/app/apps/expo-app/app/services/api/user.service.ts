/**
 * User Service
 * Handles multi-step user registration, login, and profile management
 */

import { Platform } from 'react-native';
import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type {
    RegisterStep1Request,
    RegisterStep1Response,
    RegisterStep2Request,
    RegisterStep2Response,
    RegisterStep3Response,
    UserProfile,
} from './types';

export class UserService {
    /**
     * Step 1: Phone verification with OTP
     */
    static async registerStep1(data: RegisterStep1Request): Promise<RegisterStep1Response> {
        return ApiClient.post<RegisterStep1Response>(
            API_ENDPOINTS.USERS.REGISTER_STEP1,
            data
        );
    }

    /**
     * Step 2: Submit basic information
     */
    static async registerStep2(data: RegisterStep2Request): Promise<RegisterStep2Response> {
        // Use x-www-form-urlencoded as expected by backend
        const formData = {
            session_id: data.session_id,
            name: data.name,
            age: data.age,
            email: data.email,
            ...(data.nid ? { nid: data.nid } : {}),
        };

        return ApiClient.postForm<RegisterStep2Response>(
            API_ENDPOINTS.USERS.REGISTER_STEP2,
            formData
        );
    }

    /**
     * Step 3: Upload photos and complete registration
     */
    static async registerStep3(
        sessionId: string,
        userPhoto: { uri: string; name: string; type: string },
        citizenshipFront: { uri: string; name: string; type: string },
        citizenshipBack: { uri: string; name: string; type: string }
    ): Promise<RegisterStep3Response> {
        const formData = new FormData();
        formData.append('session_id', sessionId);

        if (Platform.OS === 'web') {
            // Web: Fetch blob and append with filename and explicit type
            try {
                // User Photo
                const userPhotoBlob = await (await fetch(userPhoto.uri)).blob();
                const userPhotoTyped = new Blob([userPhotoBlob], { type: userPhoto.type || 'image/jpeg' });
                formData.append('user_photo', userPhotoTyped, userPhoto.name);
                console.log('[UserService] Processed user_photo blob:', userPhotoTyped.size, userPhotoTyped.type);

                // Citizenship Front
                const frontBlob = await (await fetch(citizenshipFront.uri)).blob();
                const frontTyped = new Blob([frontBlob], { type: citizenshipFront.type || 'image/jpeg' });
                formData.append('citizenship_photo_front', frontTyped, citizenshipFront.name);

                // Citizenship Back
                const backBlob = await (await fetch(citizenshipBack.uri)).blob();
                const backTyped = new Blob([backBlob], { type: citizenshipBack.type || 'image/jpeg' });
                formData.append('citizenship_photo_back', backTyped, citizenshipBack.name);
            } catch (e) {
                console.error('[UserService] Error preparing blobs for web upload:', e);
                throw e;
            }
        } else {
            // Native: FormData.append for files needs this specific structure
            // @ts-ignore - React Native FormData accepts this format
            formData.append('user_photo', {
                uri: userPhoto.uri,
                name: userPhoto.name,
                type: userPhoto.type,
            });

            // @ts-ignore
            formData.append('citizenship_photo_front', {
                uri: citizenshipFront.uri,
                name: citizenshipFront.name,
                type: citizenshipFront.type,
            });

            // @ts-ignore
            formData.append('citizenship_photo_back', {
                uri: citizenshipBack.uri,
                name: citizenshipBack.name,
                type: citizenshipBack.type,
            });
        }

        console.log('[UserService] Uploading photos...');
        console.log('Session ID:', sessionId);
        console.log('User photo:', userPhoto.name);
        console.log('Citizenship front:', citizenshipFront.name);
        console.log('Citizenship back:', citizenshipBack.name);

        const response = await ApiClient.upload<RegisterStep3Response>(
            API_ENDPOINTS.USERS.REGISTER_STEP3,
            formData
        );

        console.log('[UserService] Upload successful');

        // Store the token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Login with phone and OTP
     */
    static async loginWithOTP(phoneNumber: string, otp: number): Promise<RegisterStep3Response> {
        const formData = new FormData();
        formData.append('phone_number', phoneNumber);
        formData.append('otp', otp.toString());

        const response = await ApiClient.upload<RegisterStep3Response>(
            API_ENDPOINTS.USERS.LOGIN,
            formData
        );

        // Store the token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Get current user profile
     */
    static async getUserProfile(): Promise<UserProfile> {
        return ApiClient.get<UserProfile>(API_ENDPOINTS.USERS.PROFILE);
    }

    /**
     * Logout user (clear token)
     */
    static async logout(): Promise<void> {
        await ApiClient.removeToken();
    }
}

export default UserService;
