import { useSyncExternalStore } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import ApiClient from '../../app/services/api/client';
import { useNetworkStatus } from '../../app/hooks/useNetworkStatus';

export const guardianProfileKey = ['profile', 'guardian'] as const;
export const organizationProfileKey = ['profile', 'organization'] as const;
export const organizationAlertAccessKey = ['profile', 'organization-alert-access'] as const;
export const volunteerProfileKey = ['profile', 'volunteer'] as const;

export function useRoleApplicationStatus<T>(
  key: readonly ['profile', 'guardian' | 'organization' | 'volunteer' | 'organization-alert-access'],
  load: () => Promise<T>,
  { enabled = true, poll = true, scope }: { enabled?: boolean; poll?: boolean; scope?: string } = {},
) {
  const focused = useIsFocused();
  const { canReachInternet } = useNetworkStatus();
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const status = useQuery({
    queryKey: scope === undefined ? [...key, session] : [...key, session, scope],
    queryFn: load,
    enabled: enabled && focused && canReachInternet,
    retry: false,
    refetchInterval: poll && enabled && focused && canReachInternet ? 10000 : false,
  });
  const notice = !canReachInternet ? 'offline'
    : status.isError ? 'error'
    : status.isPending && status.isFetching ? 'loading' : null;

  return {
    data: status.data,
    notice: {
      state: notice,
      hasData: status.data !== undefined,
      fetching: status.isFetching,
      onRetry: () => { void status.refetch({ cancelRefetch: false }); },
    },
  } as const;
}
