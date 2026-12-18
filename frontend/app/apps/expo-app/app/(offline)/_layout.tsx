import { Stack } from 'expo-router';
import React from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export default function OfflineLayout() {
  const reduced = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: reduced ? 'none' : 'slide_from_right',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="emergency-type" />
      <Stack.Screen name="sub-emergency" />
      <Stack.Screen name="sos-preview" />
    </Stack>
  );
}