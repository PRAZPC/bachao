import { Stack } from 'expo-router';
import React from 'react';

export default function ProfileFormsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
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