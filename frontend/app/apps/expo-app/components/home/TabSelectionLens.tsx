import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { authColors } from '../../app/config/authTheme';
import { HomeIcon, type HomeIconName } from './HomeIcon';

export const TAB_HOLD_MS = 160;
const lensSize = 78;
const tabCircleSize = 52;
export const tabHaloSize = 62;
export const activeTabVisual = StyleSheet.create({
  halo: { width: tabHaloSize, height: tabHaloSize, borderRadius: tabHaloSize / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.5)' },
  circle: { width: tabCircleSize, height: tabCircleSize, borderRadius: tabCircleSize / 2, backgroundColor: authColors.red, elevation: 4, shadowColor: authColors.red, shadowOpacity: 0.32, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
});

export function tabAtPoint(x: number, y: number, slot: number, count: number) {
  'worklet';
  return slot > 0 && x >= 0 && x < slot * count && y >= -100 && y <= 80
    ? Math.floor(x / slot) : -1;
}

export function useTabLens(
  slot: number, count: number, reduced: boolean, enabled: boolean,
  land: (index: number) => void, commit: (index: number) => void,
) {
  const lensWidth = Math.min(lensSize, slot * 1.1);
  const pointer = useSharedValue(0);
  const lift = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const owner = useSharedValue(0);
  const latestCommit = useRef(commit);
  useLayoutEffect(() => { latestCommit.current = commit; }, [commit]);
  const finish = useCallback((index: number) => latestCommit.current(index), []);
  const gesture = useMemo(() => {
    function begin(x: number, source: number) {
      'worklet';
      owner.value = source;
      pointer.value = x;
      lift.value = reduced ? 1 : withTiming(1, { duration: 95 });
    }

    function drop(x: number, y: number) {
      'worklet';
      if (!owner.value) return;
      const index = tabAtPoint(x, y, slot, count);
      if (index < 0) return;
      // Move the selection on the UI thread before dismiss() can reveal it.
      land(index);
      scheduleOnRN(finish, index);
    }

    function dismiss() {
      'worklet';
      owner.value = 0;
      lift.value = reduced ? 0 : withTiming(0, { duration: 105 });
    }

    const hold = Gesture.LongPress()
      .enabled(enabled && slot > 0).minDuration(TAB_HOLD_MS).numberOfPointers(1)
      .maxDistance(10000).shouldCancelWhenOutside(false)
      .onTouchesDown((event, manager) => {
        const touch = event.changedTouches[0];
        if (!touch || event.numberOfTouches !== 1) { manager.fail(); return; }
        startX.value = touch.x;
        startY.value = touch.y;
      })
      .onStart(event => {
        if (!owner.value && tabAtPoint(event.x, event.y, slot, count) >= 0) begin(event.x, 1);
      })
      .onTouchesMove((event, manager) => {
        const touch = event.changedTouches[0];
        if (!touch) return;
        if (owner.value === 1) pointer.value = touch.x;
        else if (Math.hypot(touch.x - startX.value, touch.y - startY.value) > 14) manager.fail();
      })
      .onEnd((event, success) => { if (success && owner.value === 1) drop(event.x, event.y); })
      .onFinalize(() => { if (owner.value === 1) dismiss(); });

    const slide = Gesture.Pan()
      .enabled(enabled && slot > 0).manualActivation(true).maxPointers(1).shouldCancelWhenOutside(false)
      .onTouchesDown((event, manager) => {
        const touch = event.changedTouches[0];
        if (!touch || event.numberOfTouches !== 1 || tabAtPoint(touch.x, touch.y, slot, count) < 0) {
          manager.fail();
          return;
        }
        startX.value = touch.x;
        startY.value = touch.y;
      })
      .onTouchesMove((event, manager) => {
        if (owner.value) return;
        const touch = event.changedTouches[0];
        if (!touch) return;
        const dx = Math.abs(touch.x - startX.value);
        const dy = Math.abs(touch.y - startY.value);
        if (dx >= 5 && dx >= dy * 0.55) manager.activate();
        else if (dy > 16) manager.fail();
      })
      .onStart(event => begin(event.x, 2))
      .onUpdate(event => { pointer.value = event.x; })
      .onEnd((event, success) => { if (success && owner.value === 2) drop(event.x, event.y); })
      .onFinalize(() => { if (owner.value === 2) dismiss(); });

    return Gesture.Simultaneous(slide, hold);
  }, [count, enabled, finish, land, lift, owner, pointer, reduced, slot, startX, startY]);

  const left = useDerivedValue(() => Math.min(
    Math.max(-5, pointer.value - lensWidth / 2),
    slot * count - lensWidth + 5,
  ), [count, lensWidth, slot]);
  const motion = useAnimatedStyle(() => ({
    width: lensWidth,
    opacity: lift.value,
    transform: [{ translateX: left.value }],
  }), [lensWidth]);
  // Counter the lens translation so the clipped circles stay over the fixed icons.
  const circleMotion = useAnimatedStyle(() => ({
    transform: [{ translateX: -left.value }],
  }));
  const selectionVisibility = useAnimatedStyle(() => ({ opacity: owner.value ? 0 : 1 }));
  return { gesture, motion, circleMotion, selectionVisibility, owner };
}

type LensMotion = ReturnType<typeof useTabLens>;

export function TabSelectionLens({ motion, circleMotion, slotWidth, icons }: {
  motion: LensMotion['motion']; circleMotion: LensMotion['circleMotion']; slotWidth: number; icons: readonly (HomeIconName | undefined)[];
}) {
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      testID="home-tab-selection-lens" style={[styles.lens, motion]}>
      <Svg width="100%" height="100%" viewBox="0 0 78 78" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="tab-lens-face" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.62} />
            <Stop offset="18%" stopColor="#FFFFFF" stopOpacity={0.18} />
            <Stop offset="45%" stopColor="#FFFFFF" stopOpacity={0.04} />
            <Stop offset="73%" stopColor="#FFFFFF" stopOpacity={0.08} />
            <Stop offset="100%" stopColor="#A5ADB5" stopOpacity={0.21} />
          </LinearGradient>
          <LinearGradient id="tab-lens-rim" x1="0%" y1="0%" x2="82%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="35%" stopColor="#FFFFFF" stopOpacity={0.96} />
            <Stop offset="59%" stopColor="#B6BFC7" stopOpacity={0.65} />
            <Stop offset="86%" stopColor="#818B94" stopOpacity={0.42} />
            <Stop offset="100%" stopColor="#C7CDD2" stopOpacity={0.82} />
          </LinearGradient>
        </Defs>
        <Rect x={1.5} y={1.5} width={75} height={75} rx={22}
          fill="url(#tab-lens-face)" stroke="url(#tab-lens-rim)" strokeWidth={2.2} />
      </Svg>
      <View pointerEvents="none" style={styles.clip}>
        <Animated.View style={[styles.circleRow, { width: slotWidth * icons.length }, circleMotion]}>
          {icons.map((icon, index) => icon && (
            <View key={icon} style={[styles.circle, { left: (index + 0.5) * slotWidth - tabHaloSize / 2 }, activeTabVisual.halo]}>
              <View style={activeTabVisual.circle} />
              <View style={styles.icon}><HomeIcon name={icon} size={22} color="#fff" /></View>
            </View>
          ))}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', top: 1.5, bottom: 1.5, left: 1.5, right: 1.5, borderRadius: 22, overflow: 'hidden' },
  circleRow: { position: 'absolute', left: -1.5, top: 6.5, height: tabHaloSize },
  circle: { position: 'absolute', top: 0 },
  icon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', zIndex: 3, elevation: 5 },
  lens: {
    position: 'absolute', left: 7, top: -7, height: lensSize, zIndex: 10,
    borderRadius: 23,
    shadowColor: '#20252A', shadowOpacity: 0.16, shadowRadius: 9, shadowOffset: { width: 0, height: 4 },
  },
});
