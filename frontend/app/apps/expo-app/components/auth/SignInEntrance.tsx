import { type ReactNode, useEffect, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';

const easing = cubicBezier(0.22, 1, 0.36, 1);

export function SignInEntrance({
  active, reduced, delay, headerHeight, style, children,
}: {
  active: boolean;
  reduced: boolean;
  delay: number;
  headerHeight?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  // The form's base layout is visible. Only the temporary keyframes move or hide it.
  const [settled, setSettled] = useState(!active || reduced);
  const duration = headerHeight ? 1100 : 800;
  useEffect(() => {
    if (settled) return;
    if (!active || reduced) {
      setSettled(true);
      return;
    }
    // Drop the animation entirely even when native completion events never arrive.
    const timer = setTimeout(() => setSettled(true), delay + duration + 100);
    return () => clearTimeout(timer);
  }, [active, delay, duration, reduced, settled]);

  return (
    <Animated.View style={[style, !settled && active && !reduced && {
      animationName: {
        from: { opacity: headerHeight ? 1 : 0, transform: [{ translateY: headerHeight ? -headerHeight : 22 }] },
        to: { opacity: 1, transform: [{ translateY: 0 }] },
      },
      animationDuration: duration,
      animationDelay: delay,
      animationFillMode: 'backwards',
      animationTimingFunction: easing,
    }]}>
      {children}
    </Animated.View>
  );
}
