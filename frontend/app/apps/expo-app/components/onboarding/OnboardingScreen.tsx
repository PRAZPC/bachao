import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, BackHandler, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { entryColors, entryFonts } from '../../app/config/entryTheme';
import { EntryButton } from './EntryButton';
import { OnboardingSlide } from './OnboardingSlide';
import { introSlides } from './slides';
import { Wave } from './Wave';

const limitPage = (index: number) => Math.min(introSlides.length - 1, Math.max(0, index));

export function OnboardingScreen({
  onExit,
  reduceMotion,
}: {
  onExit: () => void;
  reduceMotion: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const currentPage = useRef(0);
  const [entrancePage, setEntrancePage] = useState<number | null>(0);
  const visitedPages = useRef(new Set([0]));
  const [waveSize, setWaveSize] = useState({ width, height });
  const [leaving, setLeaving] = useState(false);
  const position = useRef(new Animated.Value(0)).current;
  const swipeStart = useRef<{ page: number; position: number } | null>(null);
  const rise = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const lastPage = page === introSlides.length - 1;
  const pageWidth = Math.min(width, 440);
  const top = Math.max(92, insets.top + 44);
  const bottom = Math.max(36, insets.bottom + 12);
  const imageHeight = Math.max(180, Math.min(360, Math.round(height * 0.427)));

  const settleOnPage = useCallback((target: number) => {
    if (reduceMotion) {
      position.setValue(target);
      return;
    }

    Animated.timing(position, {
      toValue: target, duration: 600, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true,
    }).start();
  }, [position, reduceMotion]);

  useLayoutEffect(() => {
    settleOnPage(page);
  }, [page, settleOnPage]);

  useEffect(() => () => position.stopAnimation(), [position]);

  const goToPage = useCallback((index: number, playEntrance = false) => {
    const target = limitPage(index);
    if (target === currentPage.current) {
      settleOnPage(target);
      return;
    }

    setEntrancePage(playEntrance && !visitedPages.current.has(target) ? target : null);
    visitedPages.current.add(target);
    currentPage.current = target;
    setPage(target);
  }, [settleOnPage]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (leaving || page === 0) return false;
      goToPage(page - 1);
      return true;
    });
    return () => back.remove();
  }, [goToPage, leaving, page]);

  const swipe = useMemo(() => Gesture.Pan()
    .enabled(!leaving)
    .runOnJS(true)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onStart(() => {
      const start = { page: currentPage.current, position: currentPage.current };
      swipeStart.current = start;
      position.stopAnimation((value) => {
        if (swipeStart.current === start) start.position = value;
      });
    })
    .onUpdate(({ translationX }) => {
      if (!reduceMotion && swipeStart.current !== null) {
        position.setValue(limitPage(swipeStart.current.position - translationX / pageWidth));
      }
    })
    .onFinalize(({ translationX, velocityX }, success) => {
      const start = swipeStart.current;
      if (!start) return;
      swipeStart.current = null;
      const moved = success && (Math.abs(translationX) > pageWidth * 0.15 || Math.abs(velocityX) > 450);
      goToPage(moved ? start.page - Math.sign(translationX || velocityX) : start.page);
    }), [goToPage, leaving, pageWidth, position, reduceMotion]);

  useEffect(() => {
    if (!leaving) return;
    if (reduceMotion) {
      onExit();
      return;
    }

    const wipe = Animated.parallel([
      Animated.timing(rise, {
        toValue: 1, duration: 900, easing: Easing.bezier(0.5, 0.05, 0.25, 1), useNativeDriver: false,
      }),
      Animated.timing(drift, { toValue: 900 / 1100, duration: 900, easing: Easing.linear, useNativeDriver: false }),
    ]);
    wipe.start(({ finished }) => {
      if (finished) onExit();
    });
    return () => wipe.stop();
  }, [drift, leaving, onExit, reduceMotion, rise]);

  function advance() {
    if (lastPage) setLeaving(true);
    else goToPage(page + 1, true);
  }

  return (
    <View
      style={styles.screen}
      onLayout={({ nativeEvent: { layout } }) => setWaveSize({ width: layout.width, height: layout.height })}
    >
      <StatusBar style="dark" />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.layout, { width: pageWidth, paddingBottom: bottom }]}>
          <View style={[styles.toolbar, { top: top - 39 }]}>
            <View style={styles.languages} accessibilityLabel="Language: English">
              <Text style={[styles.language, styles.selectedLanguage]}>EN</Text>
              <Text style={styles.language} accessibilityElementsHidden importantForAccessibility="no">ने</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setLeaving(true)} hitSlop={12} style={styles.skipButton}>
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
          </View>
          <GestureDetector gesture={swipe} touchAction="pan-y">
            <View style={styles.track}>
              <Animated.View style={[styles.row, { transform: [{ translateX: Animated.multiply(position, -pageWidth) }] }]}>
                {introSlides.map((slide, index) => (
                  <View
                    key={slide.title}
                    accessibilityElementsHidden={index !== page}
                    importantForAccessibility={index !== page ? 'no-hide-descendants' : 'auto'}
                    pointerEvents={index === page ? 'auto' : 'none'}
                    style={styles.page}
                  >
                    <OnboardingSlide
                      slide={slide}
                      width={pageWidth}
                      imageHeight={imageHeight}
                      top={top}
                      animateEntrance={index === entrancePage}
                      reduceMotion={reduceMotion}
                    />
                  </View>
                ))}
              </Animated.View>
            </View>
          </GestureDetector>
          <View style={styles.footer}>
            <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${introSlides.length}`}>
              {introSlides.map((slide, index) => (
                <View key={slide.title} style={[styles.dot, index === page && styles.currentDot]} />
              ))}
            </View>
            <EntryButton title={lastPage ? 'Get started' : 'Continue'} onPress={advance} />
          </View>
        </View>
      </ScrollView>
      {leaving && !reduceMotion && (
        <View style={StyleSheet.absoluteFill} pointerEvents="auto">
          <Wave width={waveSize.width} height={waveSize.height} rise={rise} drift={drift} color={entryColors.white} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: entryColors.paper },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  layout: { flexGrow: 1 },
  toolbar: {
    position: 'absolute', left: 24, right: 24, zIndex: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  languages: {
    backgroundColor: entryColors.soft, minHeight: 34, borderRadius: 17, borderWidth: 1,
    borderColor: entryColors.line, padding: 3, flexDirection: 'row', alignItems: 'center',
  },
  language: {
    minWidth: 40, borderRadius: 13, textAlign: 'center', color: entryColors.muted,
    fontFamily: entryFonts.bold, fontSize: 12, lineHeight: 26,
  },
  selectedLanguage: { backgroundColor: entryColors.white, color: entryColors.ink },
  skipButton: { paddingHorizontal: 6, paddingVertical: 1, transform: [{ translateY: 0.75 }] },
  skip: { color: entryColors.ink, opacity: 0.6, fontFamily: entryFonts.semibold, fontSize: 13, lineHeight: 19.5 },
  track: { flexGrow: 1, overflow: 'hidden' },
  row: { flexGrow: 1, flexDirection: 'row', alignItems: 'stretch' },
  page: { flexShrink: 0 },
  footer: { marginTop: 'auto', paddingTop: 32, paddingHorizontal: 24, gap: 18 },
  dots: { alignSelf: 'flex-start', flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 9, backgroundColor: entryColors.ink, opacity: 0.25 },
  currentDot: { width: 22, opacity: 1 },
});
