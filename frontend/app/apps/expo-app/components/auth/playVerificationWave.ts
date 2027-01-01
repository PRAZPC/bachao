import { Animated, Easing } from 'react-native';

const duration = 900;

export function playVerificationWave(rise: Animated.Value, drift: Animated.Value, openVerify: () => void) {
  const wave = Animated.parallel([
    Animated.timing(rise, {
      toValue: 1, duration, easing: Easing.bezier(0.5, 0.05, 0.25, 1), useNativeDriver: false,
    }),
    Animated.timing(drift, { toValue: duration / 1100, duration, easing: Easing.linear, useNativeDriver: false }),
  ]);

  // A dropped completion callback must not trap the user under the white overlay.
  let pending = true;
  const finish = () => {
    if (!pending) return;
    pending = false;
    clearTimeout(deadline);
    openVerify();
  };
  const deadline = setTimeout(finish, duration + 150);
  wave.start(finish);
  return () => {
    pending = false;
    clearTimeout(deadline);
    wave.stop();
  };
}
