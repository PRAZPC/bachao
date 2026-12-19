import { useEffect, useState, useSyncExternalStore } from 'react';
import { HomeExperience } from '../../components/home/HomeExperience';
import ApiClient from '../services/api/client';

export default function SOSPreviewScreen() {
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

  return <HomeExperience guest={signedInSession !== session} legacyEntry="review" />;
}
