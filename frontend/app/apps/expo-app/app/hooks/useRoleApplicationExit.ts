import { useCallback, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';

export function useRoleApplicationExit(from: string | undefined, role: string, submitting: boolean, statusRoute?: Href) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const fromStatus = from === 'status' && statusRoute !== undefined;
  const fromProfile = from === 'profile' || fromStatus;
  const leave = useCallback(() => {
    if (fromStatus && statusRoute) router.dismissTo(statusRoute);
    else if (fromProfile) router.dismissTo({ pathname: '/(online)/account-details', params: { action: 'applications' } });
    else if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [fromProfile, fromStatus, router, statusRoute]);
  const requestLeave = useCallback(() => {
    if (submitting) return;
    if (fromProfile && RoleApplicationDraft.has(role)) setConfirming(true);
    else leave();
  }, [fromProfile, leave, role, submitting]);

  useFocusEffect(useCallback(() => {
    if (!fromProfile) return;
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
    clearDraft: () => { if (fromProfile) RoleApplicationDraft.clear(role); },
  };
}
