import { useLayoutEffect, useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';

const easing = Easing.bezier(0.22, 1, 0.36, 1);

export function useAuthEntrance(active: boolean, reduced: boolean, delay: number, duration: number) {
  const progress = useRef(new Animated.Value(active && !reduced ? 0 : 1)).current;

  useLayoutEffect(() => {
    // Screens can mount before the stack publishes focus. Keep the form usable in that state.
    if (reduced || !active) {
      progress.setValue(1);
      return;
    }

    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, delay, duration, easing, useNativeDriver: Platform.OS !== 'ios',
    });
    // A transition interrupted during navigation must never leave the controls invisible.
    const deadline = setTimeout(() => progress.setValue(1), delay + duration + 150);
    animation.start(({ finished }) => {
      if (finished) clearTimeout(deadline);
    });
    return () => {
      clearTimeout(deadline);
      animation.stop();
    };
  }, [active, delay, duration, progress, reduced]);

  return progress;
}
