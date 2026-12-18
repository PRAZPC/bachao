import { useEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

const sheetSpring = { damping: 31, stiffness: 350, overshootClamping: true };

export function useSheetDrag({
  travel, headerDepth, collapsed, reduced, enabled = true, headerOnly = false, scrollTop, listGesture, onCollapse,
}: {
  travel: number; headerDepth: number; collapsed: boolean; reduced: boolean; enabled?: boolean; headerOnly?: boolean;
  scrollTop: SharedValue<number>; listGesture: ReturnType<typeof Gesture.Native>;
  onCollapse: (collapsed: boolean) => void;
}) {
  const offset = useSharedValue(collapsed ? travel : 0);
  const dragStart = useSharedValue(0);
  const dragging = useSharedValue(false);
  const initialTouch = useSharedValue({ x: 0, y: 0, header: false });
  const snapPosition = useSharedValue(collapsed ? travel : 0);

  useEffect(() => {
    const destination = collapsed ? travel : 0;
    if (snapPosition.value === destination) return;
    snapPosition.value = destination;
    offset.value = reduced ? destination : withSpring(destination, sheetSpring);
  }, [collapsed, offset, reduced, snapPosition, travel]);

  const drag = useMemo(() => Gesture.Pan()
    .enabled(enabled)
    .manualActivation(true)
    .maxPointers(1)
    .simultaneousWithExternalGesture(listGesture)
    .onTouchesDown((event, manager) => {
      if (event.numberOfTouches !== 1) { manager.fail(); return; }
      const touch = event.changedTouches[0];
      initialTouch.value = { x: touch.absoluteX, y: touch.absoluteY, header: touch.y <= headerDepth };
    })
    .onTouchesMove((event, manager) => {
      if (dragging.value || event.numberOfTouches !== 1) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = Math.abs(touch.absoluteX - initialTouch.value.x);
      const dy = touch.absoluteY - initialTouch.value.y;
      if (dx > 10 && dx > Math.abs(dy)) { manager.fail(); return; }
      if (Math.abs(dy) < 6) return;
      const canDrag = collapsed || initialTouch.value.header || (!headerOnly && dy > 0 && scrollTop.value <= 1);
      if (canDrag) manager.activate();
      else manager.fail();
    })
    .onStart(() => {
      cancelAnimation(offset);
      dragging.value = true;
      dragStart.value = offset.value;
    })
    .onUpdate(event => {
      offset.value = Math.min(travel, Math.max(0, dragStart.value + event.translationY));
    })
    .onEnd((event, success) => {
      if (!success) return;
      dragging.value = false;
      const distance = offset.value - snapPosition.value;
      const velocity = Math.max(-1000, Math.min(1000, event.velocityY));
      const projected = distance + velocity * 0.10;
      const threshold = Math.min(58, travel * 0.16);
      const next = Math.abs(distance) >= 8 && Math.abs(projected) >= threshold ? projected > 0 : collapsed;
      const destination = next ? travel : 0;
      snapPosition.value = destination;
      offset.value = reduced ? destination : withSpring(destination, { ...sheetSpring, velocity });
      if (next !== collapsed) runOnJS(onCollapse)(next);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      offset.value = reduced ? snapPosition.value : withSpring(snapPosition.value, sheetSpring);
    }), [collapsed, dragStart, dragging, headerDepth, headerOnly, initialTouch, listGesture, offset, onCollapse,
      reduced, scrollTop, snapPosition, enabled, travel]);

  return { drag, offset };
}
