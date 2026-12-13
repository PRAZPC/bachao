import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { HomeGlass } from '../home/HomeGlass';

export function ReportSheet({ bottom, onGripPress, children }: { bottom: number; onGripPress?: () => void; children: ReactNode }) {
  return (
    <View pointerEvents="box-none" style={[styles.position, { bottom }]}>
      <HomeGlass sheet style={styles.sheet}>
        {onGripPress ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back to review"
            onPress={onGripPress} style={styles.gripArea}><View style={styles.grip} /></Pressable>
        ) : <View style={styles.gripArea}><View style={styles.grip} /></View>}
        {children}
      </HomeGlass>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 10, right: 10, top: 0, zIndex: 5, justifyContent: 'flex-end' },
  sheet: { maxHeight: '100%', borderRadius: 32, paddingHorizontal: 14, paddingBottom: 13 },
  gripArea: { height: 26, paddingTop: 11, alignItems: 'center' },
  grip: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.15)' },
});
