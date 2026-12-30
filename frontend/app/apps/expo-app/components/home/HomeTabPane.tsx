import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

export function HomeTabPane({ active, reduced, name, keepLayout = false, inline = false, children }: {
  active: boolean; reduced: boolean; name: string; keepLayout?: boolean; inline?: boolean; children: ReactNode;
}) {
  const progress = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    if (!active) return;
    if (reduced) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [active, progress, reduced]);

  return <Animated.View testID={'home-pane-' + name} pointerEvents={active ? 'box-none' : 'none'}
    aria-hidden={!active} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    style={[inline ? styles.inline : StyleSheet.absoluteFillObject, !active && !keepLayout && styles.hidden, {
      opacity: !active && keepLayout ? 0 : progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }],
    }]}>
    {children}
  </Animated.View>;
}

const styles = StyleSheet.create({ inline: { flexShrink: 1 }, hidden: { display: 'none' } });
