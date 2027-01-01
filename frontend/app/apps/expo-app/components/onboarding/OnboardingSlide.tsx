import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import Svg, { Path } from 'react-native-svg';

import { entryColors, entryFonts } from '../../app/config/entryTheme';
import { IntroPhoto } from './IntroPhoto';
import { BadgeGlass } from './BadgeGlass';
import type { IntroSlide } from './slides';

const enter = Easing.bezier(0.22, 1, 0.36, 1);
const copyIn = Easing.bezier(0.2, 0.9, 0.25, 1);
const cardIn = Easing.bezier(0.3, 1.5, 0.4, 1);

// Keep the entrance and idle motion on the same driver for the badge transform.
const useNativeDriver = Platform.OS !== 'android';

function appear(value: Animated.Value, duration: number, delay: number, easing: (t: number) => number) {
  return Animated.timing(value, { toValue: 1, duration, delay, easing, useNativeDriver });
}

function sway(value: Animated.Value, duration: number) {
  const timing = (toValue: number) => Animated.timing(value, {
    toValue, duration: duration / 2, easing: Easing.inOut(Easing.ease), useNativeDriver,
    isInteraction: false,
  });

  return Animated.loop(Animated.sequence([timing(1), timing(0)]));
}

function copyMotion(progress: Animated.Value, finalOpacity = 1) {
  return {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, finalOpacity] }),
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [56, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
    ],
  };
}

export function OnboardingSlide({
  slide,
  width,
  imageHeight,
  top,
  animateEntrance,
  reduceMotion,
}: {
  slide: IntroSlide;
  width: number;
  imageHeight: number;
  top: number;
  animateEntrance: boolean;
  reduceMotion: boolean;
}) {
  const initialOpacity = animateEntrance && !reduceMotion ? 0 : 1;
  const [settled, setSettled] = useState(initialOpacity === 1);
  const photo = useRef(new Animated.Value(initialOpacity)).current;
  const heading = useRef(new Animated.Value(initialOpacity)).current;
  const description = useRef(new Animated.Value(initialOpacity)).current;
  const badge = useRef(new Animated.Value(initialOpacity)).current;
  const entrance = useRef<Animated.CompositeAnimation | null>(null);
  const firstLayer = useRef(new Animated.Value(0)).current;
  const secondLayer = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => {
    if (!animateEntrance || reduceMotion) {
      setSettled(true);
      return;
    }
    setSettled(false);

    entrance.current?.stop();
    for (const value of [photo, heading, description, badge]) value.setValue(0);

    entrance.current = Animated.parallel([
      appear(photo, 1000, 0, enter),
      appear(heading, 800, 150, copyIn),
      appear(description, 800, 260, copyIn),
      appear(badge, 900, 400, cardIn),
    ]);
    // Visibility must not depend on the animation clock or its completion callback.
    const timer = setTimeout(() => setSettled(true), 1350);
    entrance.current.start(({ finished }) => {
      if (finished) setSettled(true);
    });
    return () => {
      clearTimeout(timer);
      entrance.current?.stop();
    };
  }, [animateEntrance, badge, description, heading, photo, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) return;

    const backgrounds = Animated.parallel([sway(firstLayer, 7000), sway(secondLayer, 8000)]);
    const floatingCard = Animated.sequence([Animated.delay(1400), sway(bob, 4000)]);
    backgrounds.start();
    floatingCard.start();
    return () => {
      backgrounds.stop();
      floatingCard.stop();
    };
  }, [bob, firstLayer, reduceMotion, secondLayer]);

  const [topLeft, topRight, bottomRight, bottomLeft] = slide.corners;
  const frame = {
    borderTopLeftRadius: topLeft,
    borderTopRightRadius: topRight,
    borderBottomRightRadius: bottomRight,
    borderBottomLeftRadius: bottomLeft,
  };
  const artEntry = {
    opacity: photo,
    transform: [
      { translateY: photo.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
      { scale: photo.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
    ],
  };

  const photoTarget = useRef<View>(null);

  return (
    <View style={[styles.slide, { width, paddingTop: top }]}>
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.art, { height: imageHeight }]}
      >
        {slide.layers.map((color, index) => (
          <Animated.View
            key={color}
            style={[
              styles.layer,
              frame,
              {
                backgroundColor: color,
                transform: [
                  { rotate: (index === 0 ? firstLayer : secondLayer).interpolate({
                    inputRange: [0, 1], outputRange: index === 0 ? ['-7deg', '-4deg'] : ['6deg', '3deg'],
                  }) },
                  { translateX: (index === 0 ? firstLayer : secondLayer).interpolate({
                    inputRange: [0, 1], outputRange: index === 0 ? [-10, -6] : [10, 6],
                  }) },
                  { translateY: (index === 0 ? firstLayer : secondLayer).interpolate({
                    inputRange: [0, 1], outputRange: index === 0 ? [6, 2] : [10, 4],
                  }) },
                  { scale: (index === 0 ? firstLayer : secondLayer).interpolate({
                    inputRange: [0, 1], outputRange: index === 0 ? [0.97, 0.98] : [0.95, 0.96],
                  }) },
                ],
              },
            ]}
          />
        ))}
        <Animated.View style={[styles.photo, frame, !settled && artEntry]}>
          <BlurTargetView ref={photoTarget} style={styles.image}>
            <IntroPhoto source={slide.image} />
          </BlurTargetView>
        </Animated.View>
        <Animated.View
          style={[
            styles.badge,
            slide.badge.upperRight ? styles.badgeUpper : styles.badgeLower,
            {
              opacity: settled ? 1 : badge,
              transform: [
                { scale: settled ? 1 : badge.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                { translateY: Animated.add(
                  settled ? 0 : badge.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
                  bob.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }),
                ) },
              ],
            },
          ]}
        >
          <View style={styles.badgeContent}>
            <BadgeGlass blurTarget={photoTarget} />
            <View style={[styles.badgeIcon, { backgroundColor: slide.badge.color }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path d={slide.badge.path} fill="none" stroke={entryColors.white} strokeWidth={2.4} />
              </Svg>
            </View>
            <View style={styles.badgeText}>
              <Text style={styles.badgeTitle}>{slide.badge.title}</Text>
              <Text style={styles.badgeDetail}>{slide.badge.detail}</Text>
            </View>
          </View>
        </Animated.View>
      </View>
      <View style={styles.copy}>
        <Animated.Text accessibilityRole="header" style={[styles.heading, !settled && copyMotion(heading)]}>
          {slide.title}
        </Animated.Text>
        <Animated.Text style={[styles.description, settled ? { opacity: 0.65 } : copyMotion(description, 0.65)]}>{slide.description}</Animated.Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { flex: 1, paddingHorizontal: 24 },
  art: { marginBottom: 22, marginHorizontal: 20 },
  layer: { ...StyleSheet.absoluteFill },
  photo: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute', maxWidth: '90%', borderRadius: 30, borderBottomLeftRadius: 8,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 15, shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  badgeContent: {
    overflow: 'hidden', alignItems: 'center', flexDirection: 'row', gap: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)',
    borderRadius: 30, borderBottomLeftRadius: 8, paddingVertical: 7, paddingLeft: 7, paddingRight: 18,
  },
  badgeUpper: { right: -4, top: 38 },
  badgeLower: { left: -4, bottom: 4 },
  badgeIcon: {
    width: 48, height: 48, borderRadius: 24, borderWidth: 4, borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center', justifyContent: 'center', margin: -4,
  },
  badgeText: { flexShrink: 1 },
  badgeTitle: { color: entryColors.ink, fontFamily: entryFonts.semibold, fontSize: 13 },
  badgeDetail: { color: '#3C3C42', fontFamily: entryFonts.semibold, fontSize: 11 },
  copy: { marginTop: 'auto', gap: 14 },
  heading: { color: entryColors.ink, fontFamily: entryFonts.heading, fontSize: 40, lineHeight: 42, letterSpacing: -1.4 },
  description: { color: entryColors.ink, fontFamily: entryFonts.body, fontSize: 14, lineHeight: 21, maxWidth: 300 },
});
