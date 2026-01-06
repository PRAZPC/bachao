import { Stack } from 'expo-router';

export default function SettingsLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Settings' }} />
      <Stack.Screen 
        name="profile" 
        options={{ 
          title: 'Profile',
          headerShown: false // We handle header in the profile page itself
        }} 
      />
      <Stack.Screen 
        name="account" 
        options={{ 
          title: 'Account',
          headerShown: true
        }} 
      />
      <Stack.Screen 
        name="application" 
        options={{ 
          title: 'Application',
          headerShown: true
        }} 
      />
    </Stack>
  );
}
