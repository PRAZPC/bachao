import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { authColors, authFonts } from '../../../app/config/authTheme';
import { profileEase } from './ProfileSentence';

const message = 'Couldn\u2019t save your profile. Check your connection and try again. Your details and photos are still here.';

export function ProfileSave({ saving, failed, reduced, keyboard, bottomInset, width, onSave }: {
  saving: boolean; failed: boolean; reduced: boolean; keyboard: boolean; bottomInset: number;
  width: number; onSave: () => void;
}) {
  const entrance = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const shine = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) return;
    const motion = Animated.timing(entrance, {
      toValue: 1, delay: 150, duration: 900, easing: profileEase, useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [entrance, reduced]);

  useEffect(() => {
    if (reduced || saving) return;
    shine.setValue(0);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(shine, {
        toValue: 1, delay: 1200, duration: 1344, easing: Easing.inOut(Easing.ease), useNativeDriver: true, isInteraction: false,
      }),
      Animated.delay(1656),
    ]));
    loop.start();
    return () => loop.stop();
  }, [reduced, saving, shine]);

  const label = saving ? 'Saving\u2026' : failed ? 'Try again' : 'Save and open Home';

  return (
    <View style={[styles.footer, { paddingBottom: keyboard ? 10 : Math.max(44, bottomInset + 16) }]}>
      {failed && <Text accessibilityRole="alert" style={styles.error}>{message}</Text>}
      <Animated.View style={[styles.shadow, {
        opacity: entrance, transform: [{
          translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
        }],
      }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ busy: saving, disabled: saving }} disabled={saving} onPress={onSave}>
          {({ pressed }) => (
            <View style={[styles.button, saving && styles.saving, pressed && !reduced && styles.pressed]}>
              {!reduced && !saving && (
                <Animated.View pointerEvents="none" style={[styles.shine, {
                  transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-width, width] }) }],
                }]}>
                  <Svg width="100%" height="100%">
                    <Defs>
                      <LinearGradient id="profile-shine" x1="0%" x2="100%" y1="85%" y2="0%">
                        <Stop offset="35%" stopColor="#fff" stopOpacity={0} />
                        <Stop offset="50%" stopColor="#fff" stopOpacity={0.5} />
                        <Stop offset="65%" stopColor="#fff" stopOpacity={0} />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#profile-shine)" />
                  </Svg>
                </Animated.View>
              )}
              <Text style={styles.label}>{label}</Text>
              <View style={styles.icon}>
                {saving ? <ActivityIndicator color={authColors.ink} size="small" /> : (
                  <Svg width={18} height={18} viewBox="0 0 24 24">
                    <Path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke={authColors.ink} strokeWidth={2.4} />
                  </Svg>
                )}
              </View>
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { paddingTop: 12, paddingHorizontal: 30 },
  shadow: {
    backgroundColor: authColors.red, borderRadius: 29, elevation: 5,
    shadowColor: authColors.red, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
  },
  button: {
    overflow: 'hidden', borderRadius: 29, minHeight: 58, paddingLeft: 26, paddingRight: 8,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: authColors.red,
  },
  saving: { opacity: 0.75 },
  pressed: { transform: [{ scale: 0.97 }] },
  shine: { ...StyleSheet.absoluteFillObject },
  label: { color: authColors.white, fontFamily: authFonts.bold, fontSize: 16, flexShrink: 1 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: authColors.white, justifyContent: 'center', alignItems: 'center' },
  error: {
    color: authColors.error, backgroundColor: '#FDE8E4', borderRadius: 16,
    paddingVertical: 10, paddingHorizontal: 14, fontFamily: authFonts.semibold, fontSize: 12.5, marginBottom: 8,
  },
});
