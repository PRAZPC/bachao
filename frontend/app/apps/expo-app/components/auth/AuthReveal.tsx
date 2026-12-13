import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

const defaultEase = Easing.bezier(0.22, 1, 0.36, 1);

export function AuthReveal({
  active,
  reduced,
  delay,
  duration = 800,
  children,
  style,
  motion,
  compositeOpacity,
}: {
  active: boolean;
  reduced: boolean;
  delay: number;
  duration?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  motion?: { distance: number; startScale: number; easing: typeof Easing.linear };
  compositeOpacity?: boolean;
}) {
  const easing = motion?.easing ?? defaultEase;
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
      easing,
      useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
  }, [active, delay, duration, easing, progress, reduced]);

  return (
    <Animated.View needsOffscreenAlphaCompositing={compositeOpacity} style={[style, {
      opacity: progress,
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motion?.distance ?? 22, 0] }) },
        ...(motion ? [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [motion.startScale, 1] }) }] : []),
      ],
    }]}>
      {children}
    </Animated.View>
  );
}
