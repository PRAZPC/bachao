/**
 * Base API Client
 * Handles all HTTP requests to the backend with authentication, error handling, and retry logic
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG } from '../../config/api.config';
import type { ApiError, ApiResponse } from './types';

const TOKEN_KEY = 'bachao_auth_token';
const REQUEST_ID_HEADER = 'X-Request-ID';

export class ApiClient {
    private static baseUrl = API_CONFIG.FULL_URL;
    private static timeout = API_CONFIG.TIMEOUT;

    /**
     * Generate a unique request ID
     */
    private static generateRequestId(): string {
        return `${Date.now()}-${Math.random().toString(36).substring(7)}`;
    }

    /**
     * Get stored auth token
     */
    static async getToken(): Promise<string | null> {
        try {
            return await AsyncStorage.getItem(TOKEN_KEY);
        } catch (error) {
            console.error('Error getting token:', error);
            return null;
        }
    }

    /**
     * Store auth token
     */
    static async setToken(token: string): Promise<void> {
        try {
            await AsyncStorage.setItem(TOKEN_KEY, token);
        } catch (error) {
            console.error('Error storing token:', error);
        }
    }

    /**
     * Remove auth token
     */
    static async removeToken(): Promise<void> {
        try {
            await AsyncStorage.removeItem(TOKEN_KEY);
        } catch (error) {
            console.error('Error removing token:', error);
        }
    }

    /**
     * Build headers for request
     */
    private static async buildHeaders(customHeaders?: HeadersInit): Promise<HeadersInit> {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            [REQUEST_ID_HEADER]: this.generateRequestId(),
        };

        // Merge custom headers
        if (customHeaders) {
            Object.assign(headers, customHeaders);
        }

        // Add auth token if available
        const token = await this.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        return headers;
    }

    /**
     * Handle API response
     */
    private static async handleResponse<T>(response: Response): Promise<T> {
        const requestId = response.headers.get(REQUEST_ID_HEADER);

        // Check if response is JSON
        const contentType = response.headers.get('content-type');
        const isJson = contentType?.includes('application/json');

        if (!response.ok) {
            let errorData: ApiError;

            if (isJson) {
                errorData = await response.json();
                console.log('[API] Error Response JSON:', JSON.stringify(errorData, null, 2));
            } else {
                const textError = await response.text();
                console.log('[API] Error Response Text:', textError);
                errorData = {
                    error: `HTTP ${response.status}`,
                    message: textError || response.statusText || 'An error occurred',
                    request_id: requestId || undefined,
                };
            }

            throw new ApiClientError(
                errorData.message || errorData.error,
                response.status,
                errorData,
                requestId || undefined
            );
        }

        // Success response handling
        if (isJson) {
            return await response.json();
        }

        // Handle text responses - try to parse as JSON first
        const text = await response.text();

        // If it's empty, return empty object
        if (!text || text.trim() === '') {
            return {} as T;
        }

        // Try to parse as JSON (backend might send JSON with wrong content-type)
        try {
            return JSON.parse(text);
        } catch (e) {
            // If it's not valid JSON, log warning and return wrapped text
            console.warn('[API] Non-JSON response received:', text);

            // Return the text wrapped in an object if it looks like a single value
            return { data: text } as T;
        }
    }

    /**
     * Make HTTP request with timeout and retry logic
     */
    private static async request<T>(
        endpoint: string,
        options: RequestInit = {},
        retryCount = 0
    ): Promise<T> {
        try {
            const url = `${this.baseUrl}${endpoint}`;
            const headers = await this.buildHeaders(options.headers);

            // Special handling for FormData: Allow browser to set Content-Type with boundary
            if (options.body instanceof FormData) {
                delete (headers as any)['Content-Type'];
            }

            console.log(`[API] ${options.method || 'GET'} ${url}`);
            if (options.body) {
                if (typeof options.body === 'string') {
                    try {
                        console.log('[API] Request body:', JSON.parse(options.body));
                    } catch (e) {
                        // Body is not JSON (e.g., form-urlencoded)
                        console.log('[API] Request body:', options.body);
                    }
                } else if (options.body instanceof FormData) {
                    console.log('[API] FormData upload detected');
                    // Can't easily log FormData contents in React Native
                }
            }

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.timeout);

            const response = await fetch(url, {
                ...options,
                headers,
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            console.log(`[API] Response status: ${response.status}`);

            return await this.handleResponse<T>(response);
        } catch (error: any) {
            // Retry on network errors (not on client/server errors)
            if (
                retryCount < API_CONFIG.RETRY_ATTEMPTS &&
                (error.name === 'AbortError' || error.message?.includes('Network'))
            ) {
                console.log(`Retrying request (${retryCount + 1}/${API_CONFIG.RETRY_ATTEMPTS})...`);
                await new Promise((resolve) => setTimeout(resolve, API_CONFIG.RETRY_DELAY));
                return this.request<T>(endpoint, options, retryCount + 1);
            }

            // Re-throw ApiClientError as-is
            if (error instanceof ApiClientError) {
                throw error;
            }

            // Wrap other errors
            throw new ApiClientError(
                error.message || 'Network request failed',
                0,
                { error: 'NetworkError', message: error.message }
            );
        }
    }

    /**
     * GET request
     */
    static async get<T>(endpoint: string, params?: Record<string, any>): Promise<T> {
        let url = endpoint;

        if (params) {
            const searchParams = new URLSearchParams();
            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined && value !== null) {
                    searchParams.append(key, String(value));
                }
            });
            const queryString = searchParams.toString();
            if (queryString) {
                url += `?${queryString}`;
            }
        }

        return this.request<T>(url, { method: 'GET' });
    }

    /**
     * POST request
     */
    static async post<T>(endpoint: string, data?: any): Promise<T> {
        return this.request<T>(endpoint, {
            method: 'POST',
            body: data ? JSON.stringify(data) : undefined,
        });
    }

    /**
     * POST request with x-www-form-urlencoded
     */
    static async postForm<T>(endpoint: string, data: Record<string, any>): Promise<T> {
        const searchParams = new URLSearchParams();
        Object.entries(data).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                searchParams.append(key, String(value));
            }
        });

        const headers = await this.buildHeaders();
        // Override Content-Type
        (headers as any)['Content-Type'] = 'application/x-www-form-urlencoded';

        return this.request<T>(endpoint, {
            method: 'POST',
            headers,
            body: searchParams.toString(),
        });
    }

    /**
     * PUT request
     */
    static async put<T>(endpoint: string, data?: any): Promise<T> {
        return this.request<T>(endpoint, {
            method: 'PUT',
            body: data ? JSON.stringify(data) : undefined,
        });
    }

    /**
     * PATCH request
     */
    static async patch<T>(endpoint: string, data?: any): Promise<T> {
        return this.request<T>(endpoint, {
            method: 'PATCH',
            body: data ? JSON.stringify(data) : undefined,
        });
    }

    /**
     * DELETE request
     */
    static async delete<T>(endpoint: string): Promise<T> {
        return this.request<T>(endpoint, { method: 'DELETE' });
    }

    /**
     * Upload file with multipart/form-data
     */
    static async upload<T>(endpoint: string, formData: FormData): Promise<T> {
        const headers = await this.buildHeaders();
        // Remove Content-Type to let browser set it with boundary
        delete (headers as any)['Content-Type'];

        return this.request<T>(endpoint, {
            method: 'POST',
            headers,
            body: formData,
        });
    }
}

/**
 * Custom API Error class
 */
export class ApiClientError extends Error {
    constructor(
        message: string,
        public statusCode: number,
        public data?: any,
        public requestId?: string
    ) {
        super(message);
        this.name = 'ApiClientError';
    }

    get isUnauthorized(): boolean {
        return this.statusCode === 401;
    }

    get isForbidden(): boolean {
        return this.statusCode === 403;
    }

    get isNotFound(): boolean {
        return this.statusCode === 404;
    }

    get isRateLimited(): boolean {
        return this.statusCode === 429;
    }

    get isServerError(): boolean {
        return this.statusCode >= 500;
    }
}

export default ApiClient;
