import { forwardRef, type ComponentProps } from 'react';
import { Animated, Platform } from 'react-native';
import { Path } from 'react-native-svg';

// React Native Animated injects collapsable, which isn't an SVG attribute on web.
const WebPath = forwardRef<Path, ComponentProps<typeof Path> & { collapsable?: boolean }>(
  ({ collapsable: _collapsable, ...props }, ref) => <Path {...props} ref={ref} />,
);

export const AnimatedPath = Animated.createAnimatedComponent(Platform.OS === 'web' ? WebPath : Path);
