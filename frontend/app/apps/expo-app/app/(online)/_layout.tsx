import { Stack } from 'expo-router';
import React from 'react';

export default function OnlineLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="home" />
    </Stack>
  );
}