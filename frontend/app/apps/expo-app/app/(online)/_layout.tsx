import { Stack } from 'expo-router';
import React from 'react';

export default function OnlineLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="home" />
      <Stack.Screen name="sub-emergency" />
      <Stack.Screen name="profile" />
    </Stack>
  );
}