import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Image, Keyboard, Platform, Pressable,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation, Easing, Extrapolation, interpolate, runOnJS, runOnUI, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';

import { authColors, authFonts } from '../../app/config/authTheme';
import {
  findHomeCategory, homeCategories, searchHomeProblems, type HomeCategory, type HomeProblem,
} from '../../app/data/homeEmergencies';
import { AuthReveal } from '../auth/AuthReveal';
import { HomeGlass } from './HomeGlass';
import { HomeIcon } from './HomeIcon';

export type EmergencySheetState = { kind: 'idle' } | { kind: 'category'; category: HomeCategory } | { kind: 'search' };

export function emergencySheetHeight(state: EmergencySheetState) {
  switch (state.kind) {
    case 'search': return 640;
    case 'category': return 510;
    default: return 480;
  }
}

const sheetEase = Easing.bezier(0.22, 1, 0.36, 1);
const sheetSpring = { damping: 31, stiffness: 350, overshootClamping: true };
const handleHeight = 28;
const headingHeight = 46;
const categoryHeaderHeight = 60;
const tileRows = [homeCategories.slice(0, 2), homeCategories.slice(2, 4), homeCategories.slice(4, 6)];

export function EmergencySheet({ bottom, height, state, collapsed, reduced, onCollapse, onState, onReport, children }: {
  bottom: number; height: number; state: EmergencySheetState; collapsed: boolean; reduced: boolean;
  onCollapse: (value: boolean) => void; onState: (state: EmergencySheetState) => void;
  onReport: (category: HomeCategory, problem?: HomeProblem) => void; children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const field = useRef<TextInput>(null);
  const travel = Math.max(0, height - 40);
  const previousHeight = useRef(height);
  const resizeOffset = useSharedValue(0);
  const offset = useSharedValue(collapsed ? travel : 0);
  const dragStart = useSharedValue(0);
  const dragging = useSharedValue(false);
  const initialTouch = useSharedValue({ x: 0, y: 0, header: false });
  const scrollTop = useSharedValue(0);
  const snapPosition = useSharedValue(collapsed ? travel : 0);
  const headerDepth = handleHeight + (state.kind === 'category' ? categoryHeaderHeight : headingHeight);
  const listGesture = useMemo(() => Gesture.Native(), []);
  const onScroll = useAnimatedScrollHandler(event => { scrollTop.value = Math.max(0, event.contentOffset.y); });
  const clipStyle = useAnimatedStyle(() => {
    const radius = travel > 0
      ? interpolate(offset.value, [Math.max(0, travel - 24), travel], [0, 20], Extrapolation.CLAMP)
      : 0;
    return { borderBottomLeftRadius: radius, borderBottomRightRadius: radius };
  });
  const bodyStyle = useAnimatedStyle(() => ({
    opacity: travel > 0
      ? interpolate(offset.value, [Math.max(0, travel - 32), travel], [1, 0], Extrapolation.CLAMP)
      : 1,
  }));
  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value + resizeOffset.value }],
  }));

  useEffect(() => {
    setQuery('');
    scrollTop.value = 0;
    if (state.kind !== 'search') return;
    const timer = setTimeout(() => field.current?.focus(), reduced ? 0 : 550);
    return () => clearTimeout(timer);
  }, [reduced, scrollTop, state]);

  useLayoutEffect(() => {
    const delta = height - previousHeight.current;
    previousHeight.current = height;
    if (!delta) return;
    runOnUI((change: number, instant: boolean) => {
      'worklet';
      if (instant) { resizeOffset.value = 0; return; }
      resizeOffset.value += change;
      resizeOffset.value = withTiming(0, { duration: 500, easing: sheetEase });
    })(delta, collapsed || reduced);
  }, [collapsed, height, reduced, resizeOffset]);

  useEffect(() => {
    const destination = collapsed ? travel : 0;
    if (snapPosition.value === destination) return;
    snapPosition.value = destination;
    offset.value = reduced ? destination : withSpring(destination, sheetSpring);
  }, [collapsed, offset, reduced, snapPosition, travel]);

  const drag = useMemo(() => Gesture.Pan()
    .enabled(state.kind !== 'search')
    .manualActivation(true)
    .maxPointers(1)
    .simultaneousWithExternalGesture(listGesture)
    .onTouchesDown((event, manager) => {
      if (event.numberOfTouches !== 1) { manager.fail(); return; }
      const touch = event.changedTouches[0];
      initialTouch.value = { x: touch.absoluteX, y: touch.absoluteY, header: touch.y <= headerDepth };
    })
    .onTouchesMove((event, manager) => {
      if (dragging.value || event.numberOfTouches !== 1) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = Math.abs(touch.absoluteX - initialTouch.value.x);
      const dy = touch.absoluteY - initialTouch.value.y;
      if (dx > 10 && dx > Math.abs(dy)) { manager.fail(); return; }
      if (Math.abs(dy) < 6) return;
      const canDrag = collapsed || initialTouch.value.header || (dy > 0 && scrollTop.value <= 1);
      if (canDrag) manager.activate();
      else manager.fail();
    })
    .onStart(() => {
      cancelAnimation(offset);
      dragging.value = true;
      dragStart.value = offset.value;
    })
    .onUpdate(event => {
      offset.value = Math.min(travel, Math.max(0, dragStart.value + event.translationY));
    })
    .onEnd((event, success) => {
      if (!success) return;
      dragging.value = false;
      const distance = offset.value - snapPosition.value;
      const velocity = Math.max(-1000, Math.min(1000, event.velocityY));
      const projected = distance + velocity * 0.10;
      const threshold = Math.min(58, travel * 0.16);
      const next = Math.abs(distance) >= 8 && Math.abs(projected) >= threshold ? projected > 0 : collapsed;
      const destination = next ? travel : 0;
      snapPosition.value = destination;
      offset.value = reduced ? destination : withSpring(destination, { ...sheetSpring, velocity });
      if (next !== collapsed) runOnJS(onCollapse)(next);
    })
    .onFinalize(() => {
      if (!dragging.value) return;
      dragging.value = false;
      offset.value = reduced ? snapPosition.value : withSpring(snapPosition.value, sheetSpring);
    }), [collapsed, dragStart, dragging, headerDepth, initialTouch, listGesture, offset, onCollapse,
      reduced, scrollTop, snapPosition, state.kind, travel]);

  function go(next: EmergencySheetState) {
    Keyboard.dismiss();
    onState(next);
  }

  const selected = state.kind === 'category' ? state.category : undefined;
  const problems = state.kind === 'idle' ? [] : searchHomeProblems(query, selected);

  return (
    <Animated.View pointerEvents="box-none" style={[styles.clip, { bottom }, clipStyle]}>
      <Animated.View pointerEvents="box-none" style={[styles.anchor, { height }]}>
        <GestureDetector gesture={drag} touchAction="pan-y">
          <Animated.View style={[styles.face, slideStyle]}>
            <HomeGlass sheet style={styles.sheet}>
              <Pressable accessibilityRole="button"
                accessibilityLabel={collapsed ? 'Expand emergency sheet' : 'Collapse emergency sheet'}
                disabled={state.kind === 'search'} onPress={() => onCollapse(!collapsed)} style={styles.handleArea}>
                <View style={styles.handle} />
              </Pressable>
              <Animated.View style={[styles.body, bodyStyle]}
                accessibilityElementsHidden={collapsed}
                importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
                pointerEvents={collapsed ? 'none' : 'auto'}>
                {state.kind === 'idle' ? (
                  <View style={styles.headingRow}>
                    <Text accessibilityRole="header" style={styles.heading}>What&apos;s your emergency?</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Search problems"
                      onPress={() => go({ kind: 'search' })} style={styles.searchButton}>
                      <HomeIcon name="search" />
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {selected && (
                      <View style={styles.categoryHeader}>
                        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go({ kind: 'idle' })}
                          style={styles.back}>
                          <HomeIcon name="back" />
                        </Pressable>
                        <Image source={selected.image} style={styles.categoryImage} resizeMode="contain" />
                        <View style={styles.categoryTitle}>
                          <Text style={styles.muted}>What&apos;s your emergency?</Text>
                          <Text accessibilityRole="header" style={styles.groupHeading}>{selected.title}</Text>
                        </View>
                      </View>
                    )}
                    <View style={styles.searchRow}>
                      <View style={[styles.searchField, selected && styles.groupSearch]}>
                        <HomeIcon name="search" />
                        <TextInput key={state.kind} ref={field} accessibilityLabel="Search problems"
                          placeholder="Search: fire, bleeding, flood" placeholderTextColor="#737373"
                          value={query} onChangeText={setQuery} returnKeyType="search" autoCapitalize="none"
                          style={styles.input} />
                      </View>
                      {!selected && (
                        <Pressable accessibilityRole="button" onPress={() => go({ kind: 'idle' })} style={styles.cancel}>
                          <Text style={styles.cancelText}>Cancel</Text>
                        </Pressable>
                      )}
                    </View>
                  </>
                )}
                <GestureDetector gesture={listGesture}>
                  <Animated.ScrollView key={state.kind} onScroll={onScroll} scrollEventThrottle={16}
                    keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
                    bounces={false} overScrollMode="never"
                    contentContainerStyle={state.kind === 'idle' ? undefined : styles.problems}>
                    {state.kind === 'idle' ? (
                      <>
                        <View style={styles.grid}>
                          {tileRows.map((row, rowIndex) => (
                            <View key={row[0].key} style={styles.tileRow}>
                              {row.map((category, index) => (
                                <AuthReveal key={category.key} active reduced={reduced}
                                  delay={(rowIndex * 2 + index) * 50} duration={700} style={styles.tileWrap}>
                                  <Pressable accessibilityRole="button" accessibilityLabel={category.title}
                                    onPress={() => go({ kind: 'category', category })}>
                                    {({ pressed }) => (
                                      <View style={[styles.tile, pressed && styles.tilePressed]}>
                                        <Image source={category.tile} style={styles.tileImage} resizeMode="contain" fadeDuration={0} />
                                        <Text style={styles.tileLabel}>{category.title}</Text>
                                      </View>
                                    )}
                                  </Pressable>
                                </AuthReveal>
                              ))}
                            </View>
                          ))}
                        </View>
                        {children}
                      </>
                    ) : (
                      <>
                        {!problems.length && <Text style={styles.empty}>{selected ? 'No match. Try “Something else”.' : 'No match. Try “Other”.'}</Text>}
                        {problems.map((problem, index) => {
                          const category = findHomeCategory(problem.category)!;
                          return (
                            <AuthReveal key={problem.key} active reduced={reduced || query.length > 0} delay={Math.min(index, 5) * 50} duration={700}>
                              <ProblemRow title={problem.title} category={category} problem={problem}
                                showCategory={!selected || selected.key !== category.key} onReport={onReport} />
                            </AuthReveal>
                          );
                        })}
                        {selected && <ProblemRow title="Something else" category={selected} onReport={onReport} />}
                      </>
                    )}
                  </Animated.ScrollView>
                </GestureDetector>
              </Animated.View>
            </HomeGlass>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

function ProblemRow({ title, category, problem, showCategory, onReport }: {
  title: string; category: HomeCategory; problem?: HomeProblem; showCategory?: boolean;
  onReport: (category: HomeCategory, problem?: HomeProblem) => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => onReport(category, problem)}>
      <View style={styles.problem}>
        <Image source={problem?.image ?? category.image} style={styles.problemImage} resizeMode="contain" />
        <View style={styles.problemCopy}>
          <Text style={styles.problemTitle}>{title}</Text>
          {showCategory && <Text style={styles.muted}>{category.title}</Text>}
        </View>
        <HomeIcon name="next" size={16} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', top: 0, left: 10, right: 10, zIndex: 2, overflow: 'hidden' },
  anchor: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  face: { flex: 1 },
  sheet: { flex: 1, borderRadius: 32, paddingHorizontal: 14, paddingBottom: 14 },
  handleArea: { height: handleHeight, paddingTop: 12, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.15)' },
  body: { flex: 1, minHeight: 0 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: headingHeight, marginBottom: 12, gap: 4 },
  heading: { fontFamily: authFonts.heading, fontSize: 22, letterSpacing: -0.44, color: authColors.ink, flexShrink: 1 },
  searchButton: { height: 46, width: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.7)', borderWidth: 1, borderColor: authColors.line, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: 12, paddingBottom: 5 },
  tileRow: { flexDirection: 'row', gap: 12 },
  tileWrap: { flex: 1, minWidth: 0 },
  tile: {
    height: 102, borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(17,17,19,0.10)',
    justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 14, backgroundColor: '#fff', overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 2px 0 rgba(17,17,19,0.07), 0 8px 18px rgba(17,17,19,0.07)' },
      default: { elevation: 2, shadowColor: authColors.ink, shadowRadius: 9, shadowOpacity: 0.14,
        shadowOffset: { width: 0, height: 5 } },
    }),
  },
  tilePressed: { backgroundColor: authColors.soft, transform: [{ scale: 0.97 }],
    ...Platform.select({ web: { boxShadow: 'none' }, default: { elevation: 0, shadowOpacity: 0 } }) },
  tileImage: { position: 'absolute', right: -12, top: -44, width: 160, height: 160 },
  tileLabel: { fontFamily: authFonts.bold, fontSize: 16, color: authColors.ink, lineHeight: 24, includeFontPadding: false },
  categoryHeader: { height: categoryHeaderHeight, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  categoryTitle: { flex: 1 },
  groupHeading: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 20 },
  categoryImage: { width: 60, height: 60 },
  back: { alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 20, borderColor: authColors.line, borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.65)' },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  searchField: { flex: 1, minWidth: 0, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: authColors.line, flexDirection: 'row', paddingHorizontal: 14, gap: 8, alignItems: 'center' },
  groupSearch: { height: 48 },
  input: { flex: 1, minWidth: 0, fontFamily: authFonts.body, fontSize: 15, color: authColors.ink, paddingVertical: 0, height: '100%' },
  cancel: { height: 46, paddingHorizontal: 18, borderRadius: 23, backgroundColor: authColors.soft, justifyContent: 'center' },
  cancelText: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  problems: { gap: 10, paddingBottom: 12 },
  problem: { borderRadius: 20, borderWidth: 1, borderColor: authColors.line, minHeight: 80,
    backgroundColor: 'rgba(255,255,255,0.75)', padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  problemImage: { width: 54, height: 54 },
  problemCopy: { flex: 1 },
  problemTitle: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14, lineHeight: 21 },
  muted: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 18 },
  empty: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, padding: 14 },
});
