import { useLocalSearchParams } from 'expo-router';
import ActiveReporterSos from '../../components/ActiveReporterSos';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

export default function ActiveReportScreen() {
  const { reference } = useLocalSearchParams<{ reference?: string }>();
  const { canReachInternet } = useNetworkStatus();
  return <ActiveReporterSos online={!!canReachInternet}
    requested={typeof reference === 'string' ? reference : ''} />;
}
