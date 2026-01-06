import { Stack } from 'expo-router';
import React from 'react';

export default function OfflineLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="emergency-type" />
      <Stack.Screen name="sub-emergency" />
      <Stack.Screen name="sos-preview" />
    </Stack>
  );
}