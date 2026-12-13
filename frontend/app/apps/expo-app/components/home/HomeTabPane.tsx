import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

export function HomeTabPane({ active, reduced, name, children }: {
  active: boolean; reduced: boolean; name: string; children: ReactNode;
}) {
  const offset = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => {
    if (!active) return;
    if (reduced) {
      offset.setValue(0);
      return;
    }
    offset.setValue(4);
    const animation = Animated.timing(offset, {
      toValue: 0, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [active, offset, reduced]);

  return <Animated.View testID={'home-pane-' + name} pointerEvents={active ? 'box-none' : 'none'}
    accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    style={[StyleSheet.absoluteFillObject, !active && styles.hidden, { transform: [{ translateY: offset }] }]}>
    {children}
  </Animated.View>;
}

const styles = StyleSheet.create({ hidden: { display: 'none' } });
