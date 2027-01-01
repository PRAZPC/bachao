import { useCallback, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { guardianProfileKey, organizationProfileKey, volunteerProfileKey } from '../../components/profile/useRoleApplicationStatus';
import ApiClient from '../services/api/client';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';

const applicationKeys = {
  guardian: guardianProfileKey,
  organization: organizationProfileKey,
  'volunteer-kyc': volunteerProfileKey,
};

export function useRoleApplicationExit(from: string | undefined, role: keyof typeof applicationKeys, submitting: boolean, statusRoute?: Href) {
  const router = useRouter();
  const client = useQueryClient();
  const session = ApiClient.getSessionVersion();
  const [confirming, setConfirming] = useState(false);
  const fromStatus = from === 'status' && statusRoute !== undefined;
  const fromProfile = from === 'profile' || fromStatus;
  const leave = useCallback(() => {
    if (fromStatus && statusRoute) router.dismissTo(statusRoute);
    else if (fromProfile) {
      // The Account sheet was already open. Pop the form to keep the Profile
      // screen under that sheet and preserve the selected account tab.
      if (router.canGoBack()) router.back();
      else router.dismissTo({ pathname: '/(online)/account-details', params: { action: 'applications' } });
    }
    else if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [fromProfile, fromStatus, router, statusRoute]);
  const requestLeave = useCallback(() => {
    if (submitting) return;
    if (fromProfile && RoleApplicationDraft.has(role)) setConfirming(true);
    else leave();
  }, [fromProfile, leave, role, submitting]);

  useFocusEffect(useCallback(() => {
    if (!fromProfile || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      requestLeave();
      return true;
    });
    return () => back.remove();
  }, [fromProfile, requestLeave]));

  return {
    requestLeave,
    leave,
    confirming,
    stay: () => setConfirming(false),
    keep: () => { setConfirming(false); leave(); },
    discard: () => { RoleApplicationDraft.clear(role); setConfirming(false); leave(); },
    submitted: () => {
      if (fromProfile) RoleApplicationDraft.clear(role);
      // A successful application makes just this role's cached status stale.
      void client.invalidateQueries({ queryKey: [...applicationKeys[role], session] });
    },
  };
}
