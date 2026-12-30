import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { ReporterStep } from '../../app/services/reporterLive';

const steps = ['Sent', 'Accepted', 'On the way', 'Arrived'] as const;
const progress = { sent: 0, accepted: 1, on_the_way: 2, arrived: 3 };
const sweepEase = Easing.bezier(0.22, 1, 0.36, 1);

export function TrackingProgress({ step }: { step: Exclude<ReporterStep, 'resolved' | 'cancelled'> }) {
  const position = progress[step];
  const reduced = useReducedMotion();
  const sweep = useRef(new Animated.Value(0)).current;
  const arrived = step === 'arrived';

  useEffect(() => {
    if (reduced || arrived) return;
    sweep.setValue(0);
    const animation = Animated.loop(Animated.timing(sweep, {
      toValue: 1, duration: 1900, easing: sweepEase, useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [sweep, reduced, arrived, position]);

  return (
    <View style={styles.row}>
      {steps.map((label, index) => {
        const active = index === position;
        return (
          <View key={label} style={styles.step} accessible
            accessibilityLabel={label + (active ? ', current step' : index < position ? ', complete' : ', pending')}>
            <View style={[styles.bar, (index < position || arrived) && styles.completed,
              active && !arrived && styles.current]}>
              {active && !arrived && !reduced && <Animated.View pointerEvents="none"
                style={[styles.sweep, {
                  transform: [{ scaleX: sweep.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0.06, 1, 1] }) }],
                  opacity: sweep.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 1, 0] }),
                }]}>
                <Svg width="100%" height="100%">
                  <Defs><LinearGradient id="tracking-progress" x2="100%" y2="0%">
                    <Stop offset="0" stopColor={authColors.red} />
                    <Stop offset="1" stopColor="#FF8466" />
                  </LinearGradient></Defs>
                  <Rect width="100%" height="100%" fill="url(#tracking-progress)" />
                </Svg>
              </Animated.View>}
            </View>
            <Text style={[styles.stepText, active && styles.activeStep]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, marginTop: 4, marginBottom: 14 },
  step: { flex: 1, minWidth: 0 },
  bar: { height: 8, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(17,17,19,0.09)' },
  completed: { backgroundColor: authColors.red },
  current: { backgroundColor: 'rgba(216,56,30,0.18)' },
  sweep: { ...StyleSheet.absoluteFillObject, transformOrigin: 'left center' },
  stepText: { marginTop: 6, fontFamily: authFonts.semibold, fontSize: 11, lineHeight: 13.2, color: authColors.muted },
  activeStep: { color: authColors.red },
});
