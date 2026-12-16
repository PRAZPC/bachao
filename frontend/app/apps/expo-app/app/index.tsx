import { Redirect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { LaunchSplash } from '../components/onboarding/LaunchSplash';
import { OnboardingScreen } from '../components/onboarding/OnboardingScreen';
import { RegistrationResumePrompt } from '../components/auth/RegistrationResumePrompt';
import RegistrationDraft from './services/registrationDraft';
import { readRegistrationResume } from './services/registrationResume';
import { Session, type SessionStatus } from './services/session';

export default function Index() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [splashDone, setSplashDone] = useState(false);
  const [canResume, setCanResume] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  const openSignIn = useCallback(() => router.replace('/(auth)/sign-up'), [router]);

  useEffect(() => {
    let alive = true;
    void Session.check().then(async status => {
      if (status === 'none' || status === 'invalid') {
        const saved = await readRegistrationResume();
        if (alive) setCanResume(!!saved);
      }
      if (alive) setSession(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (session === 'valid' || session === 'unverified') return <Redirect href="/(online)/home" />;
  if (!reduceMotion && !splashDone) return <LaunchSplash onDone={finishSplash} />;
  if (!session) return null;

  if (canResume) return <RegistrationResumePrompt onResume={openSignIn} onStartOver={() => {
    RegistrationDraft.clear();
    openSignIn();
  }} />;

  return <OnboardingScreen onExit={openSignIn} reduceMotion={reduceMotion} />;
}
