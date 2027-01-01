import { loadIntroPhoto } from './loadIntroPhoto';
import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet } from 'react-native';

export function IntroPhoto({ source }: { source: number }) {
  const [uri, setUri] = useState<string | null | undefined>(Platform.OS === 'web' ? null : undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    void loadIntroPhoto(source).then(result => {
      if (mounted) setUri(result);
    });
    return () => { mounted = false; };
  }, [source]);

  if (uri === undefined) return null;
  return (
    <Image
      key={attempt}
      source={uri ? { uri } : source}
      resizeMode="cover"
      style={styles.image}
      onError={() => {
        setUri(null);
        if (attempt < 2) setAttempt(attempt + 1);
      }}
    />
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
