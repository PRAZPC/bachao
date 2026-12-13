import { useLocalSearchParams } from 'expo-router';
import { ProfileLanding } from '../../components/profile/ProfileLanding';

export default function ProfilePage() {
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  return <ProfileLanding demo={__DEV__ && demo === '1'} />;
}
