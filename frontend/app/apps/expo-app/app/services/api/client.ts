/**
 * Base API Client
 * Handles all HTTP requests to the backend with authentication, error handling, and retry logic
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_CONFIG } from '../../config/api.config';
import type { ApiError, ApiResponse } from './types';

const TOKEN_KEY = 'bachao_auth_token';
const REQUEST_ID_HEADER = 'X-Request-ID';

/**
 * Optional per-request settings. Anything left out keeps the global default.
 * Used for emergency requests that must fail fast and must never trigger the sign-in redirect.
 */
export interface RequestOptions {
  /** Timeout for each attempt, in milliseconds. */
  timeoutMs?: number;
  /** How many times to retry after a timeout or network error. */
  retries?: number;
  /** Wait between retries, in milliseconds. */
  retryDelayMs?: number;
  /** Keep a 401 from clearing the session and redirecting; the caller handles it. */
  skipUnauthorizedRedirect?: boolean;
}

export class ApiClient {
  private static baseUrl = API_CONFIG.FULL_URL;
  private static timeout = API_CONFIG.TIMEOUT;

  /** Called when a request that carried a token comes back 401 (set by session.ts). */
  private static unauthorizedHandler: (() => void | Promise<void>) | null = null;

  /** Auth endpoints answer 401 for normal reasons (wrong OTP etc.); never redirect for these. */
  private static readonly NO_REDIRECT_PATHS = [
    '/users/login',
    '/users/verify-phone',
    '/users/register',
  ];

  private static sessionVersion = 0;
  private static sessionListeners = new Set<() => void>();

  static getSessionVersion = () => ApiClient.sessionVersion;

  static subscribeSession = (listener: () => void) => {
    ApiClient.sessionListeners.add(listener);
    return () => { ApiClient.sessionListeners.delete(listener); };
  };

  private static sessionChanged(): void {
    ApiClient.sessionVersion += 1;
    ApiClient.sessionListeners.forEach(listener => listener());
  }

  static setUnauthorizedHandler(handler: (() => void | Promise<void>) | null): void {
    this.unauthorizedHandler = handler;
  }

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
      // A storage error is treated like a missing token.
      return null;
    }
  }

  /**
   * Store auth token
   */
  static async setToken(token: string): Promise<void> {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
      ApiClient.sessionChanged();
    } catch (error) {
      // Nothing to do: the next request fails with 401 and the user signs in again.
    }
  }

  /**
   * Remove auth token
   */
  static async removeToken(): Promise<void> {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      ApiClient.sessionChanged();
    } catch (error) {
      // Nothing to do: the token is dropped on the next sign-in.
    }
  }

  /**
   * Build headers for request
   */
  private static async buildHeaders(
    customHeaders?: HeadersInit,
  ): Promise<HeadersInit> {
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
  static async handleResponse<T>(response: Response): Promise<T> {
    // Response headers and error bodies are intentionally not logged.

    if (!response.ok) {
      const contentType = response.headers.get('content-type');
      let errorData: any;

      if (contentType && contentType.includes('application/json')) {
        errorData = await response.json();
      } else {
        errorData = await response.text();
      }

      throw new ApiClientError(
        errorData?.message ||
          errorData?.detail ||
          `HTTP error ${response.status}`,
        response.status,
        errorData,
      );
    }

    // Tolerate empty or non-JSON success bodies (some endpoints send plain text).
    const text = await response.text();
    if (!text || text.trim() === '') {
      return {} as T;
    }
    try {
      return JSON.parse(text);
    } catch {
      return { data: text } as T;
    }
  }

  /**
   * Make HTTP request with timeout and retry logic
   */
  private static async request<T>(
    endpoint: string,
    options: RequestInit = {},
    retryCount = 0,
    requestOptions: RequestOptions = {},
  ): Promise<T> {
    let sentToken = false;
    try {
      const url = `${this.baseUrl}${endpoint}`;
      const headers = await this.buildHeaders(options.headers);
      sentToken = !!(headers as any)['Authorization'];
      // Multipart bodies need the browser to set Content-Type (with the boundary).
      if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
        delete (headers as any)['Content-Type'];
      }

      if (__DEV__) console.log(`[API] ${options.method || 'GET'} ${endpoint.split('?')[0]}`);

      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        requestOptions.timeoutMs ?? this.timeout,
      );

      let response: Response;
      try {
        response = await fetch(url, {
          ...options,
          headers,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (__DEV__) console.log(`[API] Response status: ${response.status}`);

      return await this.handleResponse<T>(response);
    } catch (error: any) {
      // A 401 on a request that carried a token means the session is gone.
      if (
        error instanceof ApiClientError &&
        error.statusCode === 401 &&
        sentToken &&
        !requestOptions.skipUnauthorizedRedirect &&
        !this.NO_REDIRECT_PATHS.some((p) => endpoint.includes(p))
      ) {
        await this.unauthorizedHandler?.();
      }

      // Retry on network errors (not on client/server errors)
      const maxRetries = requestOptions.retries ?? API_CONFIG.RETRY_ATTEMPTS;
      const retryDelay = requestOptions.retryDelayMs ?? API_CONFIG.RETRY_DELAY;
      if (
        retryCount < maxRetries &&
        (error.name === 'AbortError' || error.message?.includes('Network'))
      ) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        return this.request<T>(endpoint, options, retryCount + 1, requestOptions);
      }

      // Re-throw ApiClientError as-is
      if (error instanceof ApiClientError) {
        throw error;
      }

      // Wrap other errors
      throw new ApiClientError(error.message || 'Network request failed', 0, {
        error: 'NetworkError',
        message: error.message,
      });
    }
  }

  /**
   * GET request
   */
  static async get<T>(
    endpoint: string,
    params?: Record<string, any>,
    requestOptions?: RequestOptions,
  ): Promise<T> {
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

    return this.request<T>(url, { method: 'GET' }, 0, requestOptions);
  }

  /**
   * POST request
   */
  static async post<T>(
    endpoint: string,
    data?: any,
    requestOptions?: RequestOptions,
  ): Promise<T> {

    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    }, 0, requestOptions);
  }

  /**
   * POST request with x-www-form-urlencoded
   */
  static async postForm<T>(
    endpoint: string,
    data: Record<string, any>,
    requestOptions?: RequestOptions,
  ): Promise<T> {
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
    }, 0, requestOptions);
  }

  /**
   * PUT request
   */
  static async put<T>(endpoint: string, data?: any, requestOptions: RequestOptions = {}): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    }, 0, requestOptions);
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
  static async upload<T>(
    endpoint: string,
    formData: FormData,
    requestOptions?: RequestOptions,
  ): Promise<T> {
    const headers = await this.buildHeaders();
    // Remove Content-Type to let browser set it with boundary
    delete (headers as any)['Content-Type'];

    return this.request<T>(endpoint, {
      method: 'POST',
      headers,
      body: formData,
    }, 0, requestOptions);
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
    public requestId?: string,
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
