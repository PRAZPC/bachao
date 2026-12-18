import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

export function useSheetDismiss(onDismiss: () => void, reduced: boolean, enabled = true) {
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const gesture = useMemo(() => Gesture.Pan()
    .enabled(enabled)
    .activeOffsetY(8)
    .failOffsetX([-16, 16])
    .maxPointers(1)
    .onStart(() => {
      cancelAnimation(offset);
      start.value = offset.value;
    })
    .onUpdate(event => {
      offset.value = Math.max(0, start.value + event.translationY);
    })
    .onEnd(event => {
      const distance = event.translationY;
      if (distance >= 84 || (distance >= 26 && event.velocityY > 550)) {
        runOnJS(onDismiss)();
      }
    })
    .onFinalize(() => {
      offset.value = reduced ? 0 : withSpring(0, { damping: 29, stiffness: 340, overshootClamping: true });
    }), [enabled, offset, onDismiss, reduced, start]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  return { gesture, slide };
}

export function DismissGrip({ gesture, label, onPress }: {
  gesture: ReturnType<typeof Gesture.Pan>; label: string; onPress: () => void;
}) {
  return (
    <GestureDetector gesture={gesture} touchAction="none">
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.handle}>
        <View style={styles.line} />
      </Pressable>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  handle: { height: 26, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  line: { width: 36, height: 4, borderRadius: 4, backgroundColor: '#00000026' },
});
