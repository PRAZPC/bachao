import { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

import { homeCategories, type HomeCategory } from '../../app/data/homeEmergencies';

const fadeEase = Easing.out(Easing.cubic);

export function useHomeTileEntrance(reduced: boolean) {
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const loaded = useRef(new Set<HomeCategory['key']>());
  const revealed = useRef(false);
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  const reveal = useCallback(() => {
    if (revealed.current) return;
    revealed.current = true;
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    animation.current = Animated.timing(opacity, {
      toValue: 1, duration: 230, easing: fadeEase, useNativeDriver: true, isInteraction: false,
    });
    animation.current.start();
  }, [opacity, reduced]);

  useEffect(() => {
    if (reduced || loaded.current.size === homeCategories.length) reveal();
    // The labels and actions stay available if artwork is slow or unavailable.
    const timeout = setTimeout(reveal, 450);
    return () => clearTimeout(timeout);
  }, [reduced, reveal]);

  useEffect(() => () => {
    animation.current?.stop();
    revealed.current = false;
  }, []);

  const onLoad = useCallback((key: HomeCategory['key']) => {
    loaded.current.add(key);
    if (loaded.current.size === homeCategories.length) reveal();
  }, [reveal]);

  return { opacity, onLoad };
}
