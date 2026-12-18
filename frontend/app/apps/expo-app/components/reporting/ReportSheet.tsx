import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue,
} from 'react-native-reanimated';

import { AuthReveal } from '../auth/AuthReveal';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { HomeGlass } from '../home/HomeGlass';
import { useSheetDrag } from '../useSheetDrag';

const gripHeight = 26;
const peekHeight = 40;

function ReportGrip({ label, onPress, onLongPress }: {
  label: string; onPress?: () => void; onLongPress?: () => void;
}) {
  const handle = <View style={styles.grip} />;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      onLongPress={onLongPress} style={styles.gripArea}>{handle}</Pressable>
  ) : <View style={styles.gripArea}>{handle}</View>;
}

export function ReportSheet({ bottom, onGripPress, gripLabel = 'Back to review', children }: {
  bottom: number; onGripPress?: () => void; gripLabel?: string; children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const { gesture, slide } = useSheetDismiss(onGripPress ?? (() => {}), reduced, !!onGripPress);
  return (
    <View pointerEvents="box-none" style={[styles.position, { bottom }]}>
      <Animated.View style={[styles.content, slide]} pointerEvents="box-none">
        <AuthReveal active reduced={reduced} delay={0} duration={190} initialOpacity={0.88} distance={10} style={styles.content}>
          <HomeGlass sheet style={styles.sheet}>
            {onGripPress ? <DismissGrip gesture={gesture} label={gripLabel} onPress={onGripPress} /> : <ReportGrip label={gripLabel} />}
            {children}
          </HomeGlass>
        </AuthReveal>
      </Animated.View>
    </View>
  );
}

export function TrackingDrawer({ bottom, reduced, onHeightChange, onGripLongPress, gripName = 'tracking', enabled = true, animateEntrance = false, children }: {
  bottom: number; reduced: boolean; onHeightChange: (height: number) => void;
  onGripLongPress?: () => void; gripName?: string; enabled?: boolean; animateEntrance?: boolean; children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState(0);
  const travel = Math.max(0, height - peekHeight);
  const listGesture = useMemo(() => Gesture.Native(), []);
  const scrollTop = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(event => { scrollTop.value = Math.max(0, event.contentOffset.y); });
  const { drag, offset } = useSheetDrag({
    travel, headerDepth: gripHeight, collapsed, reduced, enabled, listGesture, scrollTop, onCollapse: setCollapsed,
  });

  useEffect(() => {
    if (height > 0) onHeightChange(collapsed ? peekHeight : height);
  }, [collapsed, height, onHeightChange]);

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
    borderRadius: travel > 0
      ? interpolate(offset.value, [Math.max(0, travel - 24), travel], [32, 20], Extrapolation.CLAMP)
      : 32,
  }));
  const clip = useAnimatedStyle(() => {
    const radius = travel > 0
      ? interpolate(offset.value, [Math.max(0, travel - 24), travel], [0, 20], Extrapolation.CLAMP)
      : 0;
    return { borderBottomLeftRadius: radius, borderBottomRightRadius: radius };
  });
  const body = useAnimatedStyle(() => ({
    opacity: travel > 0
      ? interpolate(offset.value, [Math.max(0, travel - 32), travel], [1, 0], Extrapolation.CLAMP)
      : 1,
  }));

  return (
    <Animated.View pointerEvents="box-none" style={[styles.position, styles.clip, { bottom }, clip]}>
      <GestureDetector gesture={drag} touchAction="pan-y">
        <Animated.View style={[styles.content, styles.face, slide]}
          entering={animateEntrance && !reduced ? sheetEnter : undefined}
          onLayout={event => setHeight(Math.ceil(event.nativeEvent.layout.height))}>
          <HomeGlass sheet style={[styles.sheet, styles.drawerSheet]}>
            <ReportGrip label={`${collapsed ? 'Expand' : 'Collapse'} ${gripName} sheet`}
              onPress={enabled ? () => setCollapsed(value => !value) : undefined} onLongPress={onGripLongPress} />
            <Animated.View style={[styles.content, styles.body, body]} pointerEvents={collapsed ? 'none' : 'auto'}
              accessibilityElementsHidden={collapsed}
              importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}>
              <GestureDetector gesture={listGesture}>
                <Animated.ScrollView style={styles.body} onScroll={onScroll} scrollEventThrottle={16}
                  bounces={false} overScrollMode="never" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  {children}
                </Animated.ScrollView>
              </GestureDetector>
            </Animated.View>
          </HomeGlass>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 10, right: 10, top: 0, zIndex: 5, justifyContent: 'flex-end' },
  content: { maxHeight: '100%' },
  sheet: { maxHeight: '100%', borderRadius: 32, paddingHorizontal: 14, paddingBottom: 13 },
  clip: { overflow: 'hidden' },
  face: { overflow: 'hidden' },
  drawerSheet: { borderRadius: 0 },
  body: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  gripArea: { height: gripHeight, flexShrink: 0, paddingTop: 11, alignItems: 'center' },
  grip: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.15)' },
});
