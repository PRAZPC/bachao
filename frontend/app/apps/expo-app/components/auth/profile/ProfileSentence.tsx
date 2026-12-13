import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { authColors, authFonts } from '../../../app/config/authTheme';

export const profileColors = {
  sentence: '#8B8B90', focused: '#3A3A3F', blank: '#FCEBE6',
  placeholder: '#D9806F', coral: '#E8856C', teal: '#2FA783',
};

export const profileEase = Easing.bezier(0.16, 1, 0.3, 1);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const underline = 'M1 4.5C9 1 17 1 25 4.5S41 8 49 4.5 65 1 73 4.5 89 8 99 3.5';

export function ProfileSentence({ prefix, suffix, index, active, dimmed, saving, reduced, error, children, options }: {
  prefix: string;
  suffix: string;
  index: number;
  active: boolean;
  dimmed: boolean;
  saving: boolean;
  reduced: boolean;
  error?: string;
  children: ReactNode;
  options?: ReactNode;
}) {
  const entrance = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const spotlight = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced) {
      entrance.setValue(1);
      return;
    }
    const animation = Animated.timing(entrance, {
      toValue: 1, duration: 1000, delay: 200 + index * 95, easing: profileEase, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, index, reduced]);

  useEffect(() => {
    const opacity = saving ? 0.55 : dimmed ? 0.28 : 1;
    if (reduced) {
      spotlight.setValue(opacity);
      return;
    }
    const animation = Animated.timing(spotlight, {
      toValue: opacity, duration: 350, easing: Easing.ease, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [dimmed, reduced, saving, spotlight]);

  const tone = active ? styles.focused : undefined;
  return (
    <Animated.View style={{
      opacity: Animated.multiply(entrance, spotlight),
      transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }],
    }}>
      <View style={styles.line}>
        <Text style={[styles.words, tone]}>{prefix}</Text>
        <View style={styles.blankWithPeriod}>
          {children}
          {suffix === '.' && <Text style={[styles.words, tone]}>.</Text>}
        </View>
        {suffix !== '.' && <Text style={[styles.words, tone]}>{suffix}</Text>}
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {options}
    </Animated.View>
  );
}

export function ProfileUnderline({ active, filled, error, reduced }: {
  active: boolean; filled: boolean; error: boolean; reduced: boolean;
}) {
  const visible = active || filled || error;
  const drawn = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      drawn.setValue(visible ? 1 : 0);
      return;
    }
    const animation = Animated.timing(drawn, {
      toValue: visible ? 1 : 0, duration: visible ? 750 : 200, easing: profileEase, useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [drawn, reduced, visible]);

  return (
    <View pointerEvents="none" style={styles.underline}>
      <Svg width="100%" height={9} viewBox="0 0 100 8" preserveAspectRatio="none">
        <AnimatedPath
          d={underline} fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
          stroke={error ? authColors.error : filled ? profileColors.teal : profileColors.coral}
          strokeDasharray={[110, 110]}
          strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [110, 0] })}
        />
      </Svg>
    </View>
  );
}

export const profileBlankStyles = StyleSheet.create({
  blank: { height: 38, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  highlighted: { backgroundColor: profileColors.blank },
  font: { fontFamily: authFonts.bold, fontSize: 26, color: authColors.ink, includeFontPadding: false },
});

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  blankWithPeriod: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  words: {
    color: profileColors.sentence, fontFamily: authFonts.semibold, fontSize: 26,
    lineHeight: 41.6, letterSpacing: -0.26, includeFontPadding: false,
  },
  focused: { color: profileColors.focused },
  error: {
    color: authColors.error, fontFamily: authFonts.semibold, fontSize: 13,
    lineHeight: 18.2, marginTop: 6,
  },
  underline: { position: 'absolute', left: 1, right: 1, bottom: -2, height: 9 },
});
