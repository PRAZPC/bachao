import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { LaunchSplash } from '../components/onboarding/LaunchSplash';
import { OnboardingScreen } from '../components/onboarding/OnboardingScreen';
import { Session, type SessionStatus } from './services/session';

export default function Index() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  const openSignIn = useCallback(() => router.replace('/(auth)/sign-up'), [router]);

  useEffect(() => {
    let alive = true;
    Session.check().then((status) => {
      if (alive) setSession(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (session === 'valid' || session === 'unverified') return <Redirect href="/(online)/home" />;
  if (!reduceMotion && !splashDone) return <LaunchSplash onDone={finishSplash} />;
  if (!session) return null;

  return <OnboardingScreen onExit={openSignIn} reduceMotion={reduceMotion} />;
}
