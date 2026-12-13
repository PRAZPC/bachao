import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';

export function useActivityClock(reduced: boolean) {
  const time = useSharedValue(0);
  const tick = useCallback((info: FrameInfo) => {
    'worklet';
    time.value += info.timeSincePreviousFrame ?? 0;
  }, [time]);
  const frame = useFrameCallback(tick, false);

  useFocusEffect(useCallback(() => {
    if (reduced) return;
    time.value = 0;
    function updateState(state: string | null) {
      const active = state === 'active';
      if (frame.isActive !== active) frame.setActive(active);
    }
    updateState(AppState.currentState);
    const subscription = AppState.addEventListener('change', updateState);
    return () => {
      subscription.remove();
      updateState(null);
    };
  }, [frame, reduced, time]));

  return time;
}

function easeInOut(progress: number) {
  'worklet';
  if (progress <= 0 || progress >= 1) return progress;
  // The standard ease-in-out cubic Bézier starts and ends with zero velocity.
  let lo = 0;
  let hi = 1;
  let t = progress;
  for (let i = 0; i < 8; i++) {
    const inverse = 1 - t;
    const x = 3 * inverse * inverse * t * 0.42 + 3 * inverse * t * t * 0.58 + t * t * t;
    if (x < progress) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return t * t * (3 - 2 * t);
}

export function activityWave(time: number, duration: number, delay = 0) {
  'worklet';
  const cycle = Math.max(0, time - delay) % duration / duration;
  return easeInOut(cycle <= 0.5 ? cycle * 2 : (1 - cycle) * 2);
}

export function activityShine(time: number, index: number) {
  'worklet';
  const delay = index === 1 ? 250 : index === 2 ? 500 : 0;
  const cycle = Math.max(0, time - delay) % 3400 / 3400;
  return -1.2 + 2.4 * easeInOut(Math.max(0, (cycle - 0.55) / 0.45));
}
