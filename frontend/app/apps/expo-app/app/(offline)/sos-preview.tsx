import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SOSReview } from '../../components/reporting/SOSReview';
import ApiClient from '../services/api/client';

export default function SOSPreviewScreen() {
  const params = useLocalSearchParams();
  const session = useSyncExternalStore(
    ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion,
  );
  const [signedInSession, setSignedInSession] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    void ApiClient.getToken().then(token => {
      if (active) setSignedInSession(token ? session : null);
    });
    return () => { active = false; };
  }, [session]);

  return <SOSReview params={params} allowOnline={signedInSession === session} />;
}
