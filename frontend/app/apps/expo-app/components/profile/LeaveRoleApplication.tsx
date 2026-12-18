import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authColors, authFonts } from '../../app/config/authTheme';

export function LeaveRoleApplication({ keep, discard, stay }: {
  keep: () => void; discard: () => void; stay: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(stay, reduced, true, true);
  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <GestureHandlerRootView style={[styles.frame, { paddingBottom: Math.max(10, bottom) }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter} pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          <DismissGrip gesture={gesture} label="Close and continue editing" onPress={dismiss} />
          <Text accessibilityRole="header" style={styles.title}>Leave this application?</Text>
          <Text style={styles.body}>Keep your draft to pick up where you left off while Bachau stays open.</Text>
          {[
            { label: 'Keep draft', action: keep, primary: true },
            { label: 'Discard', action: discard },
            { label: 'Continue editing', action: stay },
          ].map(item => (
            <Pressable key={item.label} accessibilityRole="button" onPress={item.action}
              style={[styles.button, item.primary && styles.primary]}>
              <Text style={[styles.label, item.primary && styles.white]}>{item.label}</Text>
            </Pressable>
          ))}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: '#FFFFFF', borderRadius: 32, padding: 22, paddingTop: 6, gap: 8 },
  title: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  body: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted, marginBottom: 6 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1111130F' },
  primary: { backgroundColor: authColors.ink },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  white: { color: '#FFFFFF' },
});
