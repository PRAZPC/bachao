import { useCallback, useState } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';

export function useRoleApplicationExit(from: string | undefined, role: string, submitting: boolean) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const fromProfile = from === 'profile';
  const leave = useCallback(() => {
    if (fromProfile) router.dismissTo('/(online)/account-details');
    else if (router.canGoBack()) router.back();
    else router.replace('/(online)/account-details');
  }, [fromProfile, router]);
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
