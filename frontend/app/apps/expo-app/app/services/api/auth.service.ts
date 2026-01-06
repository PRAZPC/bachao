/**
 * Authentication Service
 * Handles user authentication, registration, and profile management
 */

import { API_ENDPOINTS } from '../../config/api.config';
import ApiClient from './client';
import type {
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    User,
    VerifyOTPRequest,
} from './types';

export class AuthService {
    /**
     * Login with phone and password
     */
    static async login(credentials: LoginRequest): Promise<AuthResponse> {
        const response = await ApiClient.post<AuthResponse>(
            API_ENDPOINTS.AUTH.LOGIN,
            credentials
        );

        // Store the token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Register new user
     */
    static async register(userData: RegisterRequest): Promise<AuthResponse> {
        const response = await ApiClient.post<AuthResponse>(
            API_ENDPOINTS.AUTH.REGISTER,
            userData
        );

        // Store the token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Verify OTP
     */
    static async verifyOTP(data: VerifyOTPRequest): Promise<AuthResponse> {
        const response = await ApiClient.post<AuthResponse>(
            API_ENDPOINTS.AUTH.VERIFY_OTP,
            data
        );

        // Store the token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Get current authenticated user
     */
    static async getCurrentUser(): Promise<User> {
        return ApiClient.get<User>(API_ENDPOINTS.AUTH.ME);
    }

    /**
     * Refresh access token
     */
    static async refreshToken(): Promise<AuthResponse> {
        const response = await ApiClient.post<AuthResponse>(API_ENDPOINTS.AUTH.REFRESH);

        // Store the new token
        if (response.access_token) {
            await ApiClient.setToken(response.access_token);
        }

        return response;
    }

    /**
     * Logout user (clear token)
     */
    static async logout(): Promise<void> {
        await ApiClient.removeToken();
    }

    /**
     * Check if user is authenticated
     */
    static async isAuthenticated(): Promise<boolean> {
        const token = await ApiClient.getToken();
        return !!token;
    }
}

export default AuthService;
