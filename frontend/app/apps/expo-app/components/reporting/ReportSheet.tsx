import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { HomeGlass } from '../home/HomeGlass';

export function ReportSheet({ bottom, onGripPress, gripLabel = 'Back to review', onGripLongPress, collapsed, onLayout, children }: {
  bottom: number; onGripPress?: () => void; gripLabel?: string; onGripLongPress?: () => void; collapsed?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void; children: ReactNode;
}) {
  return (
    <View pointerEvents="box-none" style={[styles.position, { bottom }]}>
      <View onLayout={onLayout} style={styles.content} pointerEvents="box-none">
        <HomeGlass sheet style={[styles.sheet, collapsed && styles.collapsed]}>
          {onGripPress ? (
          <Pressable accessibilityRole="button" accessibilityLabel={gripLabel}
            onPress={onGripPress} onLongPress={onGripLongPress} style={styles.gripArea}><View style={styles.grip} /></Pressable>
        ) : <View style={styles.gripArea}><View style={styles.grip} /></View>}
          {!collapsed && children}
        </HomeGlass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 10, right: 10, top: 0, zIndex: 5, justifyContent: 'flex-end' },
  content: { maxHeight: '100%' },
  sheet: { maxHeight: '100%', borderRadius: 32, paddingHorizontal: 14, paddingBottom: 13 },
  collapsed: { minHeight: 40, borderRadius: 20 },
  gripArea: { height: 26, paddingTop: 11, alignItems: 'center' },
  grip: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.15)' },
});
