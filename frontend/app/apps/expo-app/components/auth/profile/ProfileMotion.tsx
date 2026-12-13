import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { authColors, authFonts } from '../../../app/config/authTheme';
import { profileColors, profileEase } from './ProfileSentence';

const TrackPath = Animated.createAnimatedComponent(Path);
const track = 'M3 10C12 1 21 1 30 10S48 19 57 10 75 1 84 10 102 19 111 9';
const star = 'M12 1.5c.9 5.6 4.9 9.6 10.5 10.5-5.6.9-9.6 4.9-10.5 10.5C11.1 16.9 7.1 12.9 1.5 12 7.1 11.1 11.1 7.1 12 1.5z';

export function ProfileProgress({ count, hidden, reduced }: {
  count: number; hidden: boolean; reduced: boolean;
}) {
  const completion = useRef(new Animated.Value(count)).current;
  const rotation = useRef(new Animated.Value(0)).current;
  const presence = useRef(new Animated.Value(reduced && !hidden ? 1 : 0)).current;
  const bump = useRef(new Animated.Value(1)).current;
  const previous = useRef(count);

  useEffect(() => {
    if (reduced) {
      completion.setValue(count);
      return;
    }
    const progress = Animated.timing(completion, {
      toValue: count, duration: 1000, easing: profileEase, useNativeDriver: false,
    });
    progress.start();
    return () => progress.stop();
  }, [completion, count, reduced]);

  useEffect(() => {
    if (reduced) {
      presence.setValue(hidden ? 0 : 1);
      return;
    }
    const fade = Animated.timing(presence, {
      toValue: hidden ? 0 : 1, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [hidden, presence, reduced]);

  useEffect(() => {
    if (hidden || reduced) return;
    const spin = Animated.loop(Animated.timing(rotation, {
      toValue: 1, duration: 5000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    spin.start();
    return () => spin.stop();
  }, [hidden, reduced, rotation]);

  useEffect(() => {
    const increased = count > previous.current;
    previous.current = count;
    if (!increased || reduced) return;
    bump.setValue(0);
    const animation = Animated.timing(bump, {
      toValue: 1, duration: 700, easing: profileEase, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [bump, count, reduced]);

  return (
    <Animated.View pointerEvents="none" accessibilityRole="progressbar"
      accessibilityLabel="Profile progress" accessibilityValue={{ min: 0, max: 4, now: count }}
      accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[styles.progress, {
        opacity: presence,
        transform: [{ translateY: presence.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }]}>
      <View style={styles.track}>
        <Svg width={96} height={20} viewBox="0 0 118 20">
          <Path d={track} stroke="rgba(17,17,19,0.16)" strokeWidth={2.4} strokeDasharray={[0.5, 6.5]}
            strokeLinecap="round" fill="none" />
          {count > 0 && <TrackPath d={track} stroke={count === 4 ? profileColors.teal : authColors.ink}
            strokeWidth={3} strokeDasharray={[122, 122]}
            strokeDashoffset={completion.interpolate({ inputRange: [0, 4], outputRange: [122, 0] })}
            strokeLinecap="round" fill="none" />}
        </Svg>
        <Animated.View style={[styles.marker, {
          left: completion.interpolate({ inputRange: [0, 1, 2, 3, 4], outputRange: [-7, 19, 47, 74, 102] }),
        }]}>
          <Animated.View style={{
            transform: [
              { rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
              { scale: bump.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.7, 1] }) },
            ],
          }}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path d={star} fill={count === 4 ? profileColors.teal : profileColors.coral} />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
      <Text style={[styles.count, count === 4 && styles.complete]}>{count === 4 ? '\u2713' : count + '/4'}</Text>
    </Animated.View>
  );
}

export type ProfileHintPosition = { x: number; y: number };

export function ProfileHint({ position }: { position: ProfileHintPosition }) {
  const arrival = useRef(new Animated.Value(0)).current;
  const tap = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const slide = Animated.timing(arrival, {
      toValue: 1, duration: 1250, easing: profileEase, useNativeDriver: true,
    });
    const bounce = Animated.loop(Animated.timing(tap, {
      toValue: 1, duration: 2600, delay: 1350, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    slide.start();
    bounce.start();
    return () => { slide.stop(); bounce.stop(); };
  }, [arrival, tap]);

  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.hint, {
        left: position.x - 31, top: position.y - 2, opacity: arrival,
        transform: [
          { translateY: arrival.interpolate({ inputRange: [0, 1], outputRange: [440, 0] }) },
          { rotate: position.x > 250 ? '-12deg' : '-28deg' },
        ],
      }]}>
      <Animated.View style={{
        transform: [{ translateY: tap.interpolate({
          inputRange: [0, 0.1, 0.2, 0.3, 0.4, 1], outputRange: [0, -15, 0, -15, 0, 0],
        }) }],
      }}>
        <Svg width={64.5} height={91.5} viewBox="0 0 120 170">
          <G stroke="#111" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="#fff">
            <Path d="M40 132C28 124 14 114 8 104C3 95 8 87 16 87C25 87 36 95 46 101L46 22C46 10 52 4 58 4C65 4 70 10 70 22L70 66C76 59 91 61 93 72C103 68 112 77 108 89C116 92 118 104 110 112C109 126 100 135 92 141L92 146L40 146Z" />
            <Path d="M36 147C36 141 92 141 92 147L92 160C92 168 36 168 36 160Z" />
            <Path d="M62 108V124M75 106L73 123M88 103L84 118" fill="none" />
          </G>
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.ping, {
        opacity: tap.interpolate({ inputRange: [0, 0.1, 0.19, 0.3, 0.39, 1], outputRange: [0, 0.95, 0, 0.95, 0, 0] }),
        transform: [{ scale: tap.interpolate({ inputRange: [0, 0.1, 0.19, 0.3, 0.39, 1], outputRange: [0.3, 0.45, 1.7, 0.45, 1.7, 0.3] }) }],
      }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  progress: { position: 'absolute', left: 0, right: 0, bottom: 62, height: 20, gap: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  track: { width: 96, height: 20 },
  marker: { position: 'absolute', top: 1 },
  count: { color: authColors.muted, opacity: 0.8, fontFamily: authFonts.wordmark, fontSize: 12, minWidth: 22 },
  complete: { color: profileColors.teal },
  hint: { position: 'absolute', zIndex: 5 },
  ping: { position: 'absolute', top: -13, left: 17, width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, borderColor: profileColors.coral },
});
