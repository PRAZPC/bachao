import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Session } from './services/session';

/**
 * App entry: restore the session if the stored token is still accepted by
 * the backend, otherwise start at the phone screen.
 */
export default function Index() {
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Session.check().then((status) => {
      if (!alive) return;
      setTarget(
        status === 'valid' || status === 'unverified'
          ? '/(online)/home'
          : '/(auth)/sign-up',
      );
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!target) return null;
  // @ts-ignore
  return <Redirect href={target} />;
}
