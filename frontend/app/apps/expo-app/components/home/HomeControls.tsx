import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { GestureDetector } from 'react-native-gesture-handler';
import Reanimated, { Easing as MotionEasing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { authColors, authFonts } from '../../app/config/authTheme';
import { firstMapButtonOffset, mapButtonSize, secondMapButtonOffset } from './toolbarLayout';
import { TabSelectionLens, TAB_HOLD_MS, activeTabVisual, tabHaloSize, useTabLens } from './TabSelectionLens';
import { HomeGlass } from './HomeGlass';
import { HomeIcon, type HomeIconName } from './HomeIcon';

const tabs = ['home', 'services', 'activity', 'profile'] as const;
export type HomeTab = typeof tabs[number];
const tabNames: Record<HomeTab, string> = { home: 'Home', services: 'Services', activity: 'Activity', profile: 'Profile' };
const guestTabs: readonly HomeTab[] = ['home', 'services', 'profile'];
const segmentEase = Easing.bezier(0.34, 1.3, 0.5, 1);
const indicatorEase = MotionEasing.bezier(0.22, 1, 0.36, 1);
const indicatorDuration = 360;

export function HomeToolbar({ top, compact = false, location, accuracy, offline, onMode, onAlerts, alertsExpanded, onRecenter, canAlert, showRecenter, showMapButtons = true, reduced }: {
  top: number; compact?: boolean; location: string; accuracy: string; offline: boolean; onMode?: (offline: boolean) => void;
  onAlerts?: () => void; alertsExpanded?: boolean; onRecenter: () => void; canAlert: boolean; showRecenter: boolean; showMapButtons?: boolean; reduced: boolean;
}) {
  const thumb = useRef(new Animated.Value(offline ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) { thumb.setValue(offline ? 1 : 0); return; }
    const animation = Animated.timing(thumb, {
      toValue: offline ? 1 : 0, duration: 500, easing: segmentEase, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [offline, reduced, thumb]);

  const sideBySide = compact && !!onAlerts && showRecenter;
  const mapButtonOffset = onAlerts && !compact ? secondMapButtonOffset : firstMapButtonOffset;
  const toolbarHeight = showMapButtons && (showRecenter || onAlerts)
    ? (showRecenter ? mapButtonOffset : firstMapButtonOffset) + mapButtonSize : undefined;
  return (
    <View pointerEvents="box-none" style={[styles.toolbar, { top, minHeight: toolbarHeight }]}>
      <View style={styles.pills}>
        <HomeGlass style={styles.location}>
          <View style={styles.pin}><HomeIcon name="pin" size={16} color="#fff" /></View>
          <View style={styles.copy}>
            <Text numberOfLines={1} style={styles.place}>{location}</Text>
            <Text numberOfLines={1} style={styles.accuracy}>{accuracy}</Text>
          </View>
        </HomeGlass>
        {onMode ? <HomeGlass style={styles.mode}>
          <Animated.View pointerEvents="none" style={[styles.thumb, {
            transform: [{ translateX: thumb.interpolate({ inputRange: [0, 1], outputRange: [0, 61] }) }],
          }]} />
          {[false, true].map(value => (
            <Pressable key={String(value)} accessibilityRole="button" accessibilityState={{ selected: offline === value }}
              onPress={() => onMode(value)} style={styles.modeButton}>
              <Text style={[styles.modeLabel, offline === value && styles.modeActive]}>{value ? 'Offline' : 'Online'}</Text>
            </Pressable>
          ))}
        </HomeGlass> : <HomeGlass style={styles.guestMode}>
          <Text style={[styles.modeLabel, styles.modeActive]}>SMS reporting</Text>
        </HomeGlass>}
      </View>
      <Text style={[styles.attribution, sideBySide && styles.compactAttribution]}>OpenFreeMap {'\u00a9'} OpenMapTiles, data {'\u00a9'} OpenStreetMap</Text>
      {showMapButtons && onAlerts && <HomeGlass style={[styles.round, styles.alerts, sideBySide && styles.compactAlerts]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Alerts" disabled={!canAlert}
          accessibilityState={{ disabled: !canAlert, expanded: alertsExpanded }} onPress={onAlerts} style={styles.center}>
          <HomeIcon name="alerts" />
        </Pressable>
      </HomeGlass>}
      {showMapButtons && showRecenter && (
        <HomeGlass style={[styles.round, styles.recenter, (!onAlerts || compact) && styles.recenterAlone]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Recenter" onPress={onRecenter} style={styles.center}>
            <HomeIcon name="recenter" />
          </Pressable>
        </HomeGlass>
      )}
    </View>
  );
}

function NavigationIcon({ icon, index, activeIndex, lensOwner }: {
  icon: HomeIconName; index: number; activeIndex: SharedValue<number>; lensOwner: SharedValue<number>;
}) {
  const highlight = useAnimatedStyle(() => ({
    opacity: !lensOwner.value && activeIndex.value === index ? 1 : 0,
  }));

  return (
    <>
      <HomeIcon name={icon} size={22} color="#55555A" />
      <Reanimated.View style={[StyleSheet.absoluteFill, highlight]}>
        <HomeIcon name={icon} size={22} color="#fff" />
      </Reanimated.View>
    </>
  );
}

export function HomeNavigation({ selected = 'home', bottom, reduced, onSelect, guest = false, disabled = false }: {
  selected?: HomeTab; guest?: boolean; disabled?: boolean; bottom: number; reduced: boolean; onSelect: (tab: HomeTab) => void;
}) {
  const visibleTabs = guest ? guestTabs : tabs;
  const selectedIndex = visibleTabs.indexOf(selected);
  const indicatorPosition = useSharedValue(selectedIndex);
  const activeIconIndex = useSharedValue(selectedIndex);
  const signInIndex = guest ? visibleTabs.indexOf('profile') : -1;
  const [slotWidth, setSlotWidth] = useState(0);
  const glassDestination = useRef<HomeTab | null>(null);

  const commitLens = useCallback((index: number) => {
    const tab = visibleTabs[index];
    if (tab && tab !== selected) {
      glassDestination.current = tab;
      onSelect(tab);
    }
  }, [onSelect, selected, visibleTabs]);
  const land = useCallback((index: number) => {
    'worklet';
    if (index === signInIndex) return;
    indicatorPosition.value = index;
    activeIconIndex.value = index;
  }, [activeIconIndex, indicatorPosition, signInIndex]);
  const lens = useTabLens(slotWidth, visibleTabs.length, reduced, !disabled, land, commitLens);

  function tapTab(tab: HomeTab) {
    glassDestination.current = null;
    onSelect(tab);
  }

  useLayoutEffect(() => {
    const fromGlass = glassDestination.current === selected;
    glassDestination.current = null;
    activeIconIndex.value = selectedIndex;
    // A direct tap still slides the circle. The glass gesture has already placed it.
    indicatorPosition.value = fromGlass || reduced ? selectedIndex : withTiming(selectedIndex, {
      duration: indicatorDuration,
      easing: indicatorEase,
    });
  }, [activeIconIndex, indicatorPosition, reduced, selected, selectedIndex]);

  const indicatorMotion = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorPosition.value * slotWidth }],
  }));

  return (
    <View pointerEvents="box-none" style={[styles.navigationPosition, { bottom }]}>
      <HomeGlass style={styles.navigation}>
        <GestureDetector gesture={lens.gesture} touchAction="none">
          <View style={styles.navRow} onLayout={event => setSlotWidth(event.nativeEvent.layout.width / visibleTabs.length)}>
            {slotWidth > 0 && (
              <Reanimated.View testID="home-tab-indicator" pointerEvents="none"
                style={[styles.knobRing, { left: (slotWidth - tabHaloSize) / 2 }, activeTabVisual.halo,
                  indicatorMotion, lens.selectionVisibility]}>
                <View style={activeTabVisual.circle} />
              </Reanimated.View>
            )}
            {visibleTabs.map((tab, index) => (
              <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={guest && tab === 'profile' ? 'Sign in' : tabNames[tab]}
                disabled={disabled} accessibilityState={{ selected: selected === tab, disabled }} onPress={() => tapTab(tab)}
                delayLongPress={TAB_HOLD_MS} onLongPress={() => undefined} style={styles.navItem}>
                <View pointerEvents="none" style={styles.navIcon}>
                  {guest && tab === 'profile' ? <Text style={styles.modeLabel}>Sign in</Text>
                    : <NavigationIcon icon={tab} index={index} activeIndex={activeIconIndex} lensOwner={lens.owner} />}
                </View>
              </Pressable>
            ))}
          </View>
        </GestureDetector>
      </HomeGlass>
      {slotWidth > 0 && <TabSelectionLens motion={lens.motion} circleMotion={lens.circleMotion} slotWidth={slotWidth}
        icons={visibleTabs.map(tab => guest && tab === 'profile' ? undefined : tab)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { position: 'absolute', left: 14, right: 14, zIndex: 4 },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  location: {
    flex: 1, minWidth: 0, height: 48, paddingLeft: 8, paddingRight: 16, gap: 10,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 8,
    flexDirection: 'row', alignItems: 'center',
  },
  pin: { width: 32, height: 32, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 5, backgroundColor: authColors.red, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  place: { fontFamily: authFonts.bold, fontSize: 13, color: authColors.ink, lineHeight: 15.6 },
  accuracy: { fontFamily: authFonts.body, fontSize: 11, color: authColors.muted, lineHeight: 13.2 },
  guestMode: { minHeight: 48, borderRadius: 24, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  mode: { height: 48, width: 132, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 8, borderBottomLeftRadius: 24, padding: 4, flexDirection: 'row' },
  thumb: { position: 'absolute', top: 4, left: 4, width: 61, height: 38, borderRadius: 20, borderBottomRightRadius: 5, backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.10, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  modeButton: { flex: 1, alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  modeLabel: { fontFamily: authFonts.bold, fontSize: 12.5, color: authColors.muted },
  modeActive: { color: authColors.ink },
  attribution: { marginLeft: 4, marginTop: 6, alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(255,255,255,0.75)', color: '#555', fontFamily: authFonts.body, fontSize: 9, lineHeight: 11.7, overflow: 'hidden' },
  round: { position: 'absolute', right: 0, width: mapButtonSize, height: mapButtonSize, borderRadius: mapButtonSize / 2 },
  compactAttribution: { marginRight: mapButtonSize * 2 + 20 },
  compactAlerts: { right: mapButtonSize + 12 },
  alerts: { top: firstMapButtonOffset },
  recenter: { top: secondMapButtonOffset },
  recenterAlone: { top: firstMapButtonOffset },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  navigationPosition: { position: 'absolute', left: 22, right: 22, zIndex: 9 },
  navigation: { height: 64, borderRadius: 32, paddingHorizontal: 6 },
  navRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  navItem: { height: '100%', flex: 1, alignItems: 'center', justifyContent: 'center' },
  knobRing: { position: 'absolute' },
  navIcon: { zIndex: 3, elevation: 5 },
});
