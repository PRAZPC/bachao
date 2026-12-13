import { Redirect, useLocalSearchParams } from 'expo-router';

export default function ProfilePage() {
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  return <Redirect href={{ pathname: '/(online)/home', params: { tab: __DEV__ && demo === '1' ? 'profile-demo' : 'profile' } }} />;
}
