import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authColors, authFonts } from '../../app/config/authTheme';

export function LeaveRoleApplication({ keep, discard, stay }: {
  keep: () => void; discard: () => void; stay: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={stay}>
      <View style={[styles.frame, { paddingBottom: Math.max(10, bottom) }]}>
        <View style={styles.sheet} accessibilityViewIsModal>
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: '#FFFFFF', borderRadius: 32, padding: 22, gap: 8 },
  title: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  body: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted, marginBottom: 6 },
  button: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1111130F' },
  primary: { backgroundColor: authColors.ink },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  white: { color: '#FFFFFF' },
});
