/**
 * User Service
 * Handles multi-step user registration, login, and profile management
 */
import { Platform } from 'react-native';
import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type {
  PhoneCodeReceipt,
  RegisterStep1Request,
  RegisterStep1Response,
  RegisterStep2Request,
  RegisterStep2Response,
  RegisterStep3Response,
  UserProfile,
} from './types';

export type EmergencyContact = { id: string; name: string; phone_number: string };

// Sending or verifying a one-time code may already have succeeded on the server.
// Return control to the form instead of replaying the same request automatically.
const phoneCodeOptions = { retries: 0, timeoutMs: 10_000 };

export class UserService {
  static requestPhoneCode(phoneNumber: string): Promise<PhoneCodeReceipt> {
    return ApiClient.post<PhoneCodeReceipt>(
      API_ENDPOINTS.USERS.PHONE_CODE,
      { phone_number: phoneNumber },
      phoneCodeOptions,
    );
  }

  /**
   * Step 1: Phone verification with OTP
   */
  static async registerStep1(
    data: RegisterStep1Request,
  ): Promise<RegisterStep1Response> {
    return ApiClient.post<RegisterStep1Response>(
      API_ENDPOINTS.USERS.REGISTER_STEP1,
      data,
      phoneCodeOptions,
    );
  }

  /**
   * Unified phone verification (checks if user exists and handles accordingly)
   */
  static async verifyPhone(
    phoneNumber: string,
    otp: number,
    challengeId?: string,
  ): Promise<{
    is_new_user: boolean;
    session_id?: string;
    session_expires_at?: string;
    access_token?: string;
    message: string;
  }> {
    const response = await ApiClient.post<{
      is_new_user: boolean;
      session_id?: string;
      session_expires_at?: string;
      access_token?: string;
      message: string;
    }>(API_ENDPOINTS.USERS.VERIFY_PHONE, {
      phone_number: phoneNumber,
      otp,
      challenge_id: challengeId,
    }, phoneCodeOptions);

    // If login successful, store token
    if (response.access_token) {
      await ApiClient.setToken(response.access_token);
    }

    return response;
  }

  /**
   * Step 2: Submit basic information
   */
  static async registerStep2(
    data: RegisterStep2Request,
  ): Promise<RegisterStep2Response> {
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
      formData,
    );
  }

  /**
   * Step 3: Upload photos and complete registration
   */
  static async registerStep3(
    sessionId: string,
    userPhoto: { uri: string; name: string; type: string },
    citizenshipFront: { uri: string; name: string; type: string },
    citizenshipBack: { uri: string; name: string; type: string },
  ): Promise<RegisterStep3Response> {
    const formData = new FormData();
    formData.append('session_id', sessionId);

    const appendFile = async (
      field: string,
      file: { uri: string; name: string; type: string },
    ) => {
      if (Platform.OS === 'web') {
        // Web: turn the picked uri into a real file part with a filename and type.
        const blob = await (await fetch(file.uri)).blob();
        formData.append(
          field,
          new Blob([blob], { type: file.type || 'image/jpeg' }),
          file.name,
        );
      } else {
        // React Native: FormData accepts this uri/name/type shape.
        // @ts-ignore
        formData.append(field, { uri: file.uri, name: file.name, type: file.type });
      }
    };

    await appendFile('user_photo', userPhoto);
    await appendFile('citizenship_photo_front', citizenshipFront);
    await appendFile('citizenship_photo_back', citizenshipBack);

    const response = await ApiClient.upload<RegisterStep3Response>(
      API_ENDPOINTS.USERS.REGISTER_STEP3,
      formData,
    );

    // Store the token
    if (response.access_token) {
      await ApiClient.setToken(response.access_token);
    }

    return response;
  }

  /**
   * Login with phone and OTP
   */
  static async loginWithOTP(
    phoneNumber: string,
    otp: number,
  ): Promise<RegisterStep3Response> {
    const formData = new FormData();
    formData.append('phone_number', phoneNumber);
    formData.append('otp', otp.toString());

    const response = await ApiClient.upload<RegisterStep3Response>(
      API_ENDPOINTS.USERS.LOGIN,
      formData,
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
  static getEmergencyContacts() {
    return ApiClient.get<{ contacts: EmergencyContact[] }>(API_ENDPOINTS.USERS.CONTACTS);
  }

  static saveEmergencyContact(details: Omit<EmergencyContact, 'id'>, id?: string) {
    return id ? ApiClient.put<EmergencyContact>(API_ENDPOINTS.USERS.CONTACT(id), details) :
      ApiClient.post<EmergencyContact>(API_ENDPOINTS.USERS.CONTACTS, details);
  }

  static removeEmergencyContact(id: string) {
    return ApiClient.delete(API_ENDPOINTS.USERS.CONTACT(id));
  }

  static saveMedicalId(details: { blood_group: string | null; allergies: string; conditions: string }) {
    return ApiClient.put<Pick<UserProfile, 'blood_group' | 'medical_allergies' | 'medical_conditions'>>(
      API_ENDPOINTS.USERS.MEDICAL_ID, details,
    );
  }

  static async getUserProfile(): Promise<UserProfile> {
    return ApiClient.get<UserProfile>(API_ENDPOINTS.USERS.PROFILE);
  }
}

export default UserService;
