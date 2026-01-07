import { Stack } from 'expo-router';


export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-up" /> {/* Phone input */}
      <Stack.Screen name="otp-verify" />
      <Stack.Screen name="user-type-select" />
      <Stack.Screen name="(profile-forms)" />
      <Stack.Screen name="document-upload" />
    </Stack>
  );
}