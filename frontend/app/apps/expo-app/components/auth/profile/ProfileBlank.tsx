import { type Ref, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, TextInput, type TextInputProps, type TextStyle, View } from 'react-native';

import { authColors, authFonts } from '../../../app/config/authTheme';
import { profileBlankStyles, profileColors, ProfileUnderline } from './ProfileSentence';

const accentColors = [profileColors.coral, profileColors.teal, authColors.amber, '#8B84E8'];

export function ProfileBlank({ inputRef, maximum, active, error, reduced, value, placeholder, ...props }: TextInputProps & {
  inputRef: Ref<TextInput>;
  maximum: number;
  active: boolean;
  error: boolean;
  reduced: boolean;
  value: string;
  placeholder: string;
}) {
  const [measured, setMeasured] = useState(() => (value || placeholder).length * 13);
  const pulse = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const seen = useRef(value.trim());
  const filled = !!value.trim();
  const width = Math.min(maximum, measured + 18);
  const displayedWidth = useRef(new Animated.Value(width)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const laidOut = useRef(false);

  useEffect(() => {
    if (!laidOut.current || reduced) {
      displayedWidth.setValue(width);
      return;
    }
    const resize = Animated.timing(displayedWidth, {
      toValue: width, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    });
    resize.start();
    return () => resize.stop();
  }, [displayedWidth, reduced, width]);

  useEffect(() => {
    if (!error || reduced) return;
    shake.setValue(0);
    const animation = Animated.timing(shake, { toValue: 1, duration: 400, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [error, reduced, shake]);

  useEffect(() => {
    if (reduced || active || error || !filled || value.trim() === seen.current) return;
    seen.current = value.trim();
    pop.setValue(0);
    const animation = Animated.timing(pop, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [active, error, filled, pop, reduced, value]);

  useEffect(() => {
    if (reduced || filled || active || error) return;
    pulse.setValue(0);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1500, delay: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, error, filled, pulse, reduced]);

  return (
    <Animated.View style={{ width: displayedWidth }}>
      <Animated.View style={[profileBlankStyles.blank, {
        transform: [
          { translateX: shake.interpolate({ inputRange: [0, 0.25, 0.6, 1], outputRange: [0, -7, 5, 0] }) },
          { translateY: pop.interpolate({ inputRange: [0, 0.3, 0.75, 1], outputRange: [0, -4, 0, 0] }) },
          { scale: pop.interpolate({ inputRange: [0, 0.3, 0.75, 1], outputRange: [1, 1.04, 1, 1] }) },
        ],
      }]}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.measure}>
          <Text style={styles.measureText} onLayout={event => {
            const next = event.nativeEvent.layout.width;
            if (!laidOut.current) displayedWidth.setValue(Math.min(maximum, next + 18));
            laidOut.current = true;
            setMeasured(next);
          }}>
            {value || placeholder}
          </Text>
        </View>
        {!reduced && !filled && !active && !error && (
          <Animated.View pointerEvents="none" style={[styles.halo, {
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] }),
          }]} />
        )}
        <TextInput
          {...props}
          ref={inputRef}
          value={value}
          placeholder={placeholder}
          placeholderTextColor={profileColors.placeholder}
          selectionColor={authColors.red}
          style={[
            profileBlankStyles.blank, profileBlankStyles.font, styles.input,
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as TextStyle),
            (!filled || active || error) && profileBlankStyles.highlighted,
            !filled && styles.placeholder,
            error && styles.invalid,
            measured + 18 > maximum && { fontSize: 25 * maximum / (measured + 18) },
          ]}
        />
        <ProfileUnderline active={active} filled={filled} error={error} reduced={reduced} />
        {!reduced && filled && !active && !error && (
          <View pointerEvents="none" style={styles.sparks}>
            {Array.from({ length: 8 }, (_, index) => (
              <Animated.View key={index} style={[styles.spark, {
                backgroundColor: accentColors[index % accentColors.length],
                opacity: pop.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { rotate: (index * 45 - 90) + 'deg' },
                  { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [-8, -34] }) },
                  { scaleY: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                ],
              }]} />
            ))}
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  measure: { position: 'absolute', top: 1, left: 0, width: 4096, opacity: 0, alignItems: 'flex-start' },
  measureText: { fontFamily: authFonts.bold, fontSize: 25, includeFontPadding: false },
  input: { width: '100%', paddingVertical: 0, paddingHorizontal: 6, textAlign: 'center' },
  placeholder: { fontFamily: authFonts.semibold },
  invalid: { color: authColors.error },
  halo: { ...StyleSheet.absoluteFillObject, margin: -5, borderRadius: 12, backgroundColor: profileColors.coral },
  sparks: { position: 'absolute', right: -4, top: '55%' },
  spark: { position: 'absolute', left: -1.5, top: -5, width: 3, height: 10, borderRadius: 3 },
});
