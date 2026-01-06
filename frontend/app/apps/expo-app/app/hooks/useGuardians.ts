/**
 * Guardians Hooks
 * React Query hooks for guardian operations
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GuardiansService } from '../services/api';
import type { RegisterGuardianRequest, UpdateLocationRequest } from '../services/api';

const GUARDIANS_KEYS = {
    all: ['guardians'] as const,
    lists: () => [...GUARDIANS_KEYS.all, 'list'] as const,
    list: (filters: any) => [...GUARDIANS_KEYS.lists(), filters] as const,
    details: () => [...GUARDIANS_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...GUARDIANS_KEYS.details(), id] as const,
};

/**
 * Hook to get list of guardians
 */
export function useGuardians(params?: Parameters<typeof GuardiansService.getGuardians>[0]) {
    return useQuery({
        queryKey: GUARDIANS_KEYS.list(params),
        queryFn: () => GuardiansService.getGuardians(params),
    });
}

/**
 * Hook to get guardian by ID
 */
export function useGuardian(id: number) {
    return useQuery({
        queryKey: GUARDIANS_KEYS.detail(id),
        queryFn: () => GuardiansService.getGuardian(id),
        enabled: !!id,
    });
}

/**
 * Hook to register as guardian
 */
export function useRegisterGuardian() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (data: RegisterGuardianRequest) =>
            GuardiansService.registerGuardian(data),
        onSuccess: () => {
            // Invalidate guardians lists
            queryClient.invalidateQueries({ queryKey: GUARDIANS_KEYS.lists() });
        },
    });
}

/**
 * Hook to update guardian location
 */
export function useUpdateGuardianLocation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (location: UpdateLocationRequest) =>
            GuardiansService.updateLocation(location),
        onSuccess: (data) => {
            // Update cache for this guardian
            queryClient.setQueryData(GUARDIANS_KEYS.detail(data.id), data);
            // Invalidate lists
            queryClient.invalidateQueries({ queryKey: GUARDIANS_KEYS.lists() });
        },
    });
}

/**
 * Hook to approve guardian (admin only)
 */
export function useApproveGuardian() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => GuardiansService.approveGuardian(id),
        onSuccess: (data) => {
            // Update cache for this guardian
            queryClient.setQueryData(GUARDIANS_KEYS.detail(data.id), data);
            // Invalidate lists
            queryClient.invalidateQueries({ queryKey: GUARDIANS_KEYS.lists() });
        },
    });
}
