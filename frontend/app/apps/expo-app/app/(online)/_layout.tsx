import { Redirect, Stack } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { Session } from '../services/session';

/**
 * Route guard for everything signed-in users see. Without a token the
 * backend accepts, the visitor is sent back to the phone screen.
 */
export default function OnlineLayout() {
  const reduced = useReducedMotion();
  const sheetOptions = { presentation: 'transparentModal', animation: reduced ? 'none' : 'slide_from_bottom' } as const;
  const [gate, setGate] = useState<'checking' | 'allowed' | 'denied'>('checking');

  useEffect(() => {
    let alive = true;
    Session.check().then((status) => {
      if (!alive) return;
      setGate(status === 'valid' || status === 'unverified' ? 'allowed' : 'denied');
    });
    return () => {
      alive = false;
    };
  }, []);

  if (gate === 'checking') return null;
  if (gate === 'denied') return <Redirect href="/(auth)/sign-up" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduced ? 'none' : 'fade',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="home" />
      <Stack.Screen name="sub-emergency" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="account-details" options={sheetOptions} />
      <Stack.Screen name="guardian-incidents" />
      <Stack.Screen name="organization-alerts" />
      <Stack.Screen name="organization-members" options={sheetOptions} />
      <Stack.Screen name="organization-status" options={sheetOptions} />
      <Stack.Screen name="volunteer-status" options={sheetOptions} />
    </Stack>
  );
}
