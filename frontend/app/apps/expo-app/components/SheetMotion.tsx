import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { FadeInUp, cancelAnimation, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

export const sheetEnter = FadeInUp.duration(180);
const dismissDuration = 130;

export function useSheetDismiss(onDismiss: () => void, reduced: boolean, enabled = true, animateExit = false, onGestureDismiss?: () => void) {
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const visibility = useSharedValue(1);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishDismiss = useCallback(() => {
    if (dismissTimer.current === null) return;
    clearTimeout(dismissTimer.current);
    dismissTimer.current = null;
    onDismiss();
  }, [onDismiss]);

  useEffect(() => () => {
    if (dismissTimer.current !== null) clearTimeout(dismissTimer.current);
    dismissTimer.current = null;
    cancelAnimation(visibility);
  }, [visibility]);

  const dismiss = useCallback(() => {
    if (!enabled || closingRef.current) return;
    if (reduced || !animateExit) {
      onDismiss();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    // Remove the modal backdrop even when native completion is interrupted.
    dismissTimer.current = setTimeout(finishDismiss, dismissDuration + 90);
    visibility.value = withTiming(0, { duration: dismissDuration }, finished => {
      if (finished) runOnJS(finishDismiss)();
    });
  }, [animateExit, enabled, finishDismiss, onDismiss, reduced, visibility]);
  const finishGesture = onGestureDismiss ?? dismiss;
  const gesture = useMemo(() => Gesture.Pan()
    .enabled(enabled && !closing)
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
        runOnJS(finishGesture)();
      }
    })
    .onFinalize(() => {
      offset.value = reduced ? 0 : withSpring(0, { damping: 29, stiffness: 340, overshootClamping: true });
    }), [closing, finishGesture, enabled, offset, reduced, start]);
  const slide = useAnimatedStyle(() => ({
    opacity: visibility.value,
    transform: [{ translateY: offset.value + (1 - visibility.value) * 14 }],
  }));
  return { gesture, slide, dismiss, closing, offset };
}

export function SheetBackdrop({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  if (Platform.OS === 'web') {
    // The web modal focus trap can focus a Pressable even when it is excluded from tab order.
    return <View aria-hidden style={StyleSheet.absoluteFill} {...{ onClick: disabled ? undefined : onPress }} />;
  }
  return <Pressable accessible={false} disabled={disabled} onPress={onPress} style={StyleSheet.absoluteFill} />;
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
