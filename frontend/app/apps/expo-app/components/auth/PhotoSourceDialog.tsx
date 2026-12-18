import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authColors, authFonts } from '../../app/config/authTheme';

export function PhotoSourceDialog({ title, replacing, reduced, onCamera, onGallery, onClose }: {
  title: string;
  replacing: boolean;
  reduced: boolean;
  onCamera: () => void;
  onGallery: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);
  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <GestureHandlerRootView style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter} pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          <DismissGrip gesture={gesture} label="Close photo options" onPress={dismiss} />
          <Text accessibilityRole="header" style={styles.title}>{replacing ? 'Replace ' : 'Add '}{title}?</Text>
          {replacing && <Text style={styles.body}>Your other photos stay as they are.</Text>}
          {[
            { label: 'Take a new photo', action: onCamera, primary: true },
            { label: 'Choose from gallery', action: onGallery },
            { label: 'Cancel', action: onClose },
          ].map(item => (
            <Pressable key={item.label} accessibilityRole="button" onPress={item.action}
              style={[styles.button, item.primary && styles.primary]}>
              <Text style={[styles.label, item.primary && styles.primaryText]}>{item.label}</Text>
            </Pressable>
          ))}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, padding: 22, paddingTop: 6, gap: 8, borderRadius: 32, backgroundColor: '#FFFFFF' },
  title: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 22 },
  body: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, marginBottom: 6 },
  button: { minHeight: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1111130F' },
  primary: { backgroundColor: authColors.ink },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  primaryText: { color: '#FFFFFF' },
});
