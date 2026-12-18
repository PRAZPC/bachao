import { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';


export default function AuthLayout() {
  const reduced = useReducedMotion();

  return (
    <Stack screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'default' }}>
      <Stack.Screen name="sign-up" /> {/* Phone input */}
      <Stack.Screen name="otp-verify" options={{ animation: reduced ? 'none' : 'fade' }} />
      <Stack.Screen name="user-type-select" />
      <Stack.Screen name="profile-setup" />
      <Stack.Screen name="(profile-forms)" />
      <Stack.Screen name="document-upload" />
    </Stack>
  );
}