import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

export function AuthReveal({
  active,
  reduced,
  delay,
  duration = 800,
  initialOpacity = 0,
  distance = 22,
  children,
  style,
}: {
  active: boolean;
  reduced: boolean;
  delay: number;
  duration?: number;
  initialOpacity?: number;
  distance?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    if (!active) return;

    progress.setValue(0);

    const enter = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
  }, [active, delay, duration, progress, reduced]);

  return (
    <Animated.View style={[style, {
      opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [initialOpacity, 1] }),
      transform: [{
        translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }),
      }],
    }]}>
      {children}
    </Animated.View>
  );
}
