import { type ReactNode, useLayoutEffect, useRef } from 'react';
import {
  Animated, Easing, type LayoutChangeEvent, Platform, StyleSheet,
  type StyleProp, View, type ViewStyle,
} from 'react-native';

import { authColors } from '../../app/config/authTheme';

export function AuthReturnScreen({ active, animate, children, onLayout, style }: {
  active: boolean;
  animate: boolean;
  children: ReactNode;
  onLayout: (event: LayoutChangeEvent) => void;
  style: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  const offset = useRef(new Animated.Value(0)).current;
  // The native stack fades its screens. The web stack switches them immediately.
  const animateOnWeb = Platform.OS === 'web' && animate;

  useLayoutEffect(() => {
    if (!active || !animateOnWeb) return;
    opacity.setValue(0);
    offset.setValue(24);

    const easing = Easing.bezier(0.22, 1, 0.36, 1);
    const entrance = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 350, easing, useNativeDriver: true }),
      Animated.timing(offset, { toValue: 0, duration: 450, easing, useNativeDriver: true }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [active, animateOnWeb, offset, opacity]);

  return (
    <View style={[styles.container, animateOnWeb && styles.returnBackground]}>
      <Animated.View
        style={[style, animateOnWeb && { opacity, transform: [{ translateX: offset }] }]}
        onLayout={onLayout}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  returnBackground: { backgroundColor: authColors.paper, overflow: 'hidden' },
});
