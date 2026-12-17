import { Stack } from 'expo-router';
import React from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export default function ProfileFormsLayout() {
  const reduced = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduced ? 'none' : 'slide_from_right',
        gestureEnabled: true,
      }}
    >
        <Stack.Screen name="civilian" />
        <Stack.Screen name="organization" />
        <Stack.Screen name="contact-soon" />
        <Stack.Screen name="guardian" />
        <Stack.Screen name="application-submitted" />
        <Stack.Screen name="volunteer-kyc" />
        <Stack.Screen name="v-application-submitted" />
    </Stack>
  );
}