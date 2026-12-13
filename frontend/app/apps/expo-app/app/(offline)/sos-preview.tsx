import { useLocalSearchParams } from 'expo-router';
import { SOSReview } from '../../components/reporting/SOSReview';

export default function SOSPreviewScreen() {
  return <SOSReview params={useLocalSearchParams()} />;
}
