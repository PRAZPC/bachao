/**
 * Authentication Hooks
 * React Query hooks for authentication operations
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthService } from '../services/api';
import type { LoginRequest, RegisterRequest, VerifyOTPRequest } from '../services/api';

const AUTH_KEYS = {
    currentUser: ['auth', 'currentUser'] as const,
    isAuthenticated: ['auth', 'isAuthenticated'] as const,
};

/**
 * Hook to get current authenticated user
 */
export function useCurrentUser() {
    return useQuery({
        queryKey: AUTH_KEYS.currentUser,
        queryFn: () => AuthService.getCurrentUser(),
        retry: false,
        staleTime: 5 * 60 * 1000, // 5 minutes
    });
}

/**
 * Hook to check if user is authenticated
 */
export function useIsAuthenticated() {
    return useQuery({
        queryKey: AUTH_KEYS.isAuthenticated,
        queryFn: () => AuthService.isAuthenticated(),
        staleTime: Infinity,
    });
}

/**
 * Hook to login user
 */
export function useLogin() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (credentials: LoginRequest) => AuthService.login(credentials),
        onSuccess: (data) => {
            // Update cache with user data
            queryClient.setQueryData(AUTH_KEYS.currentUser, data.user);
            queryClient.setQueryData(AUTH_KEYS.isAuthenticated, true);
        },
    });
}

/**
 * Hook to register new user
 */
export function useRegister() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (userData: RegisterRequest) => AuthService.register(userData),
        onSuccess: (data) => {
            // Update cache with user data
            queryClient.setQueryData(AUTH_KEYS.currentUser, data.user);
            queryClient.setQueryData(AUTH_KEYS.isAuthenticated, true);
        },
    });
}

/**
 * Hook to verify OTP
 */
export function useVerifyOTP() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (data: VerifyOTPRequest) => AuthService.verifyOTP(data),
        onSuccess: (data) => {
            // Update cache with user data
            queryClient.setQueryData(AUTH_KEYS.currentUser, data.user);
            queryClient.setQueryData(AUTH_KEYS.isAuthenticated, true);
        },
    });
}

/**
 * Hook to logout user
 */
export function useLogout() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => AuthService.logout(),
        onSuccess: () => {
            // Clear all cached data
            queryClient.clear();
        },
    });
}

/**
 * Hook to refresh token
 */
export function useRefreshToken() {
    return useMutation({
        mutationFn: () => AuthService.refreshToken(),
    });
}
