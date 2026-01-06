/**
 * SOS Hooks
 * React Query hooks for SOS emergency operations
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SOSService } from '../services/api';
import type { CreateSOSRequest, UpdateLocationRequest } from '../services/api';

const SOS_KEYS = {
    all: ['sos'] as const,
    lists: () => [...SOS_KEYS.all, 'list'] as const,
    list: (filters: any) => [...SOS_KEYS.lists(), filters] as const,
    details: () => [...SOS_KEYS.all, 'detail'] as const,
    detail: (id: number) => [...SOS_KEYS.details(), id] as const,
};

/**
 * Hook to get SOS by ID
 */
export function useSOS(id: number) {
    return useQuery({
        queryKey: SOS_KEYS.detail(id),
        queryFn: () => SOSService.getSOS(id),
        enabled: !!id,
    });
}

/**
 * Hook to list SOS incidents
 */
export function useSOSList(params?: Parameters<typeof SOSService.listSOS>[0]) {
    return useQuery({
        queryKey: SOS_KEYS.list(params),
        queryFn: () => SOSService.listSOS(params),
    });
}

/**
 * Hook to create new SOS
 */
export function useCreateSOS() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (data: CreateSOSRequest) => SOSService.createSOS(data),
        onSuccess: () => {
            // Invalidate and refetch SOS lists
            queryClient.invalidateQueries({ queryKey: SOS_KEYS.lists() });
        },
    });
}

/**
 * Hook to update SOS location
 */
export function useUpdateSOSLocation() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, location }: { id: number; location: UpdateLocationRequest }) =>
            SOSService.updateSOSLocation(id, location),
        onSuccess: (data) => {
            // Update cache for this specific SOS
            queryClient.setQueryData(SOS_KEYS.detail(data.id), data);
            // Invalidate lists
            queryClient.invalidateQueries({ queryKey: SOS_KEYS.lists() });
        },
    });
}

/**
 * Hook to cancel SOS
 */
export function useCancelSOS() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => SOSService.cancelSOS(id),
        onSuccess: (data) => {
            // Update cache for this specific SOS
            queryClient.setQueryData(SOS_KEYS.detail(data.id), data);
            // Invalidate lists
            queryClient.invalidateQueries({ queryKey: SOS_KEYS.lists() });
        },
    });
}
