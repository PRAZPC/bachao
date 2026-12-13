import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { EnglishLanguageIndicator } from '../onboarding/EnglishLanguageIndicator';
import { AuthReveal } from './AuthReveal';
import { SignInWave } from './SignInWave';

export function SignInHeader({ width, top, active, reduced, returning, onSignUp }: {
  width: number;
  top: number;
  active: boolean;
  reduced: boolean;
  returning: boolean;
  onSignUp: () => void;
}) {
  const skipEntrance = reduced || returning;
  const drop = useRef(new Animated.Value(skipEntrance ? 1 : 0)).current;

  useEffect(() => {
    drop.setValue(skipEntrance ? 1 : 0);
    if (!active || skipEntrance) return;
    const enter = Animated.timing(drop, {
      toValue: 1, duration: 1100, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
  }, [active, drop, skipEntrance]);

  return (
    <Animated.View style={[styles.header, {
      transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-250, 0] }) }],
    }]}>
      <SignInWave width={width} active={active} reduced={reduced} />
      <AuthReveal style={[styles.brandPosition, { top: top + 4 }]} active={active} reduced={skipEntrance} delay={350}>
        <Text style={styles.brand}>Bachau</Text>
      </AuthReveal>
      <AuthReveal style={[styles.languagePosition, { top: top + 1 }]} active={active} reduced={skipEntrance} delay={430}>
        <EnglishLanguageIndicator />
      </AuthReveal>
      <AuthReveal style={[styles.signUpPosition, { top }]} active={active} reduced={skipEntrance} delay={430}>
        <Pressable accessibilityRole="button" onPress={onSignUp} style={styles.signUpButton}>
          <Text style={styles.signUpLabel}>Sign up</Text>
        </Pressable>
      </AuthReveal>
      <AuthReveal style={styles.titlePosition} active={active} reduced={skipEntrance} delay={510}>
        <Text accessibilityRole="header" style={styles.title}>Sign in</Text>
      </AuthReveal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: { height: 250, backgroundColor: authColors.white, zIndex: 1 },
  brandPosition: { position: 'absolute', left: 22 },
  brand: { color: authColors.ink, fontFamily: authFonts.brand, fontSize: 20, lineHeight: 24, letterSpacing: -0.8 },
  languagePosition: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  signUpPosition: { position: 'absolute', right: 22 },
  signUpButton: {
    borderWidth: 1, borderColor: authColors.line, backgroundColor: authColors.white,
    borderRadius: 99, paddingVertical: 8, paddingHorizontal: 16,
  },
  signUpLabel: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 13, lineHeight: 19.5 },
  titlePosition: { position: 'absolute', bottom: 52, left: 22, right: 22 },
  title: {
    textAlign: 'center', color: authColors.ink, fontFamily: authFonts.signInTitle,
    fontSize: 46, lineHeight: 48.3, letterSpacing: -1.61,
  },
});
