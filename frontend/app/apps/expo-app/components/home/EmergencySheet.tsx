import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Image, Keyboard, Pressable,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing, Extrapolation, interpolate, runOnUI, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';

import { authColors, authFonts } from '../../app/config/authTheme';
import {
  findHomeCategory, homeCategories, searchHomeProblems, type HomeCategory, type HomeProblem,
} from '../../app/data/homeEmergencies';
import { AuthReveal } from '../auth/AuthReveal';
import { useSheetDrag } from '../useSheetDrag';
import { EmergencyTile, emergencyTileHeight } from './EmergencyTile';
import { HomeGlass } from './HomeGlass';
import { homeDrawerTabHeight } from './HomeDrawerTabs';
import { HomeTabPane } from './HomeTabPane';
import { HomeIcon } from './HomeIcon';
import { type useHomeTileEntrance } from './useHomeTileEntrance';

export type EmergencySheetState = { kind: 'idle' } | { kind: 'category'; category: HomeCategory } | { kind: 'search' };

const sheetEase = Easing.bezier(0.22, 1, 0.36, 1);
const handleHeight = 28;
const headingHeight = 48;
const categoryHeaderHeight = 60;
const gridGap = 12;
const gridPaddingBottom = 8;
const headingMarginBottom = 10;
const sheetPaddingBottom = 14;
const tileRows = [homeCategories.slice(0, 2), homeCategories.slice(2, 4), homeCategories.slice(4, 6)];

export function emergencySheetHeight(state: EmergencySheetState) {
  switch (state.kind) {
    case 'search': return 640;
    case 'category': return 510;
    default:
      return handleHeight + headingHeight + headingMarginBottom + tileRows.length * emergencyTileHeight +
        (tileRows.length - 1) * gridGap + gridPaddingBottom + sheetPaddingBottom;
  }
}

export function EmergencySheet({ bottom, height, state, collapsed, reduced, tileEntrance, categoryQuery, onCategoryQuery, onCollapse, onState, onReport, tabs, alerts, alertsSelected = false, children }: {
  bottom: number; height: number; state: EmergencySheetState; collapsed: boolean; reduced: boolean;
  tileEntrance: ReturnType<typeof useHomeTileEntrance>;
  categoryQuery: string; onCategoryQuery: (query: string) => void;
  onCollapse: (value: boolean) => void; onState: (state: EmergencySheetState) => void;
  onReport: (category: HomeCategory, problem?: HomeProblem) => void;
  tabs?: ReactNode; alerts?: ReactNode; alertsSelected?: boolean; children?: ReactNode;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const selected = state.kind === 'category' ? state.category : undefined;
  const query = selected ? categoryQuery : searchQuery;
  const field = useRef<TextInput>(null);
  const travel = Math.max(0, height - (tabs ? homeDrawerTabHeight : 40));
  const previousHeight = useRef(height);
  const resizeOffset = useSharedValue(0);
  const scrollTop = useSharedValue(0);
  const headerDepth = (tabs ? homeDrawerTabHeight : handleHeight) + (state.kind === 'category' ? categoryHeaderHeight : headingHeight);
  const listGesture = useMemo(() => Gesture.Native(), []);
  const { drag, offset } = useSheetDrag({
    travel, headerDepth, collapsed, reduced, enabled: alertsSelected || state.kind !== 'search',
    headerOnly: alertsSelected, scrollTop, listGesture, onCollapse,
  });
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
    setSearchQuery('');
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


  function go(next: EmergencySheetState) {
    Keyboard.dismiss();
    onState(next);
  }

  const problems = state.kind === 'idle' ? [] : searchHomeProblems(query, selected);

  return (
    <Animated.View pointerEvents="box-none" style={[styles.clip, { bottom }, clipStyle]}>
      <Animated.View pointerEvents="box-none" style={[styles.anchor, { height }]}>
        <GestureDetector gesture={drag} touchAction="pan-y">
          <Animated.View style={[styles.face, slideStyle]}>
            <HomeGlass sheet style={[styles.sheet, !!tabs && styles.tabbedSheet]}>
              {tabs ?? <Pressable accessibilityRole="button"
                accessibilityLabel={collapsed ? 'Expand emergency sheet' : 'Collapse emergency sheet'}
                disabled={state.kind === 'search'} onPress={() => onCollapse(!collapsed)} style={styles.handleArea}>
                <View style={styles.handle} />
              </Pressable>}
              <Animated.View style={[styles.body, bodyStyle]}
                accessibilityElementsHidden={collapsed}
                importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
                pointerEvents={collapsed ? 'none' : 'auto'}>
                <HomeTabPane name="emergency-drawer" active={!alertsSelected} keepLayout reduced={reduced || !tabs}>
                  {state.kind === 'idle' ? (
                    <View style={[styles.headingRow, !!tabs && styles.tabbedHeading]}>
                      <Text accessibilityRole="header" style={styles.heading}>What&apos;s your emergency?</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Search problems"
                        onPress={() => go({ kind: 'search' })} style={styles.searchButton}>
                        <HomeIcon name="search" size={19} />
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
                            value={query} onChangeText={selected ? onCategoryQuery : setSearchQuery} returnKeyType="search" autoCapitalize="none"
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
                            {tileRows.map(row => (
                              <View key={row[0].key} style={styles.tileRow}>
                                {row.map(category => (
                                  <EmergencyTile key={category.key} category={category} artOpacity={tileEntrance.opacity}
                                    onArtLoad={tileEntrance.onLoad} onPress={() => go({ kind: 'category', category })} />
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
                          {selected && <ProblemRow title="Something else" detail="Not in the list" category={selected} onReport={onReport} />}
                        </>
                      )}
                    </Animated.ScrollView>
                  </GestureDetector>
                </HomeTabPane>
                <HomeTabPane name="alerts-drawer" active={alertsSelected} keepLayout reduced={reduced}>
                  {alerts}
                </HomeTabPane>
              </Animated.View>
            </HomeGlass>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

function ProblemRow({ title, detail, category, problem, showCategory, onReport }: {
  title: string; detail?: string; category: HomeCategory; problem?: HomeProblem; showCategory?: boolean;
  onReport: (category: HomeCategory, problem?: HomeProblem) => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => onReport(category, problem)}>
      <View style={styles.problem}>
        <Image source={problem?.image ?? category.image} style={styles.problemImage} resizeMode="contain" />
        <View style={styles.problemCopy}>
          <Text style={styles.problemTitle}>{title}</Text>
          {(detail || showCategory) && <Text style={styles.muted}>{detail ?? category.title}</Text>}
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
  sheet: { flex: 1, borderRadius: 32, paddingHorizontal: 14, paddingBottom: sheetPaddingBottom },
  tabbedSheet: { paddingBottom: 6 },
  tabbedHeading: { marginBottom: 0 },
  handleArea: { height: handleHeight, paddingTop: 9, alignItems: 'center' },
  handle: { width: 36, height: 4, borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.15)' },
  body: { flex: 1, minHeight: 0 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: headingHeight, marginBottom: headingMarginBottom, paddingHorizontal: 4, gap: 6 },
  heading: { fontFamily: authFonts.heading, fontSize: 22, letterSpacing: -0.44, color: authColors.ink, flexShrink: 1 },
  searchButton: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.70)', borderWidth: 1, borderColor: authColors.line, alignItems: 'center', justifyContent: 'center' },
  searchCircle: { height: 40, width: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.7)', borderWidth: 1, borderColor: authColors.line, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: gridGap, paddingBottom: gridPaddingBottom },
  tileRow: { flexDirection: 'row', gap: gridGap },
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
