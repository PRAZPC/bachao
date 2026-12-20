import { Redirect, Stack, usePathname } from 'expo-router';
import { GuardianAlertBanner } from '../../components/guardian/GuardianAlertBanner';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { authColors } from '../config/authTheme';
import { Session } from '../services/session';

/**
 * Route guard for everything signed-in users see. Without a token the
 * backend accepts, the visitor is sent back to the phone screen.
 */
export default function OnlineLayout() {
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const sheetOptions = { presentation: 'transparentModal', animation: 'none' } as const;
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

  if (gate === 'checking') {
    return <View style={styles.loading}>
      <ActivityIndicator accessibilityLabel="Opening Bachao" color={authColors.red} />
    </View>;
  }
  if (gate === 'denied') return <Redirect href="/(auth)/sign-up" />;

  return (
    <View style={styles.content}>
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
        <Stack.Screen name="guardian-status" options={sheetOptions} />
        <Stack.Screen name="organization-alerts" />
        <Stack.Screen name="organization-members" options={sheetOptions} />
        <Stack.Screen name="organization-status" options={sheetOptions} />
        <Stack.Screen name="volunteer-status" options={sheetOptions} />
      </Stack>
      <GuardianAlertBanner active={pathname !== '/guardian-incidents'} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, backgroundColor: authColors.paper },
  loading: { flex: 1, backgroundColor: authColors.paper, justifyContent: 'center', alignItems: 'center' },
});
