import { useAuthEntrance } from './useAuthEntrance';
import { type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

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
  const progress = useAuthEntrance(active, reduced, delay, duration);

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
