import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';

export function ReportClosureConfirmation({ visible, pending, error, onKeepTracking, onConfirm }: {
  visible: boolean; pending: boolean; error: string; onKeepTracking: () => void; onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeepTracking}
      accessibilityViewIsModal>
      <View style={styles.scrim}>
        <View style={styles.dialog}>
          <View style={styles.grip} />
          <Text accessibilityRole="header" style={styles.dialogTitle}>Are you safe now?</Text>
          <Text style={styles.dialogBody}>Confirm only if you no longer need help. This closes your report.</Text>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Confirm I am safe" onPress={onConfirm} disabled={pending}
            style={[styles.modalButton, styles.confirm, pending && styles.pending]}>
            <Text style={styles.confirmText}>{pending ? 'Closing report…' : 'Yes, I’m safe'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onKeepTracking} disabled={pending}
            style={[styles.modalButton, styles.keepTracking, pending && styles.pending]}>
            <Text style={styles.keepText}>Keep tracking</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ReportClosed({ state, markedSafe, reference, onDone }: {
  state: 'resolved' | 'cancelled'; markedSafe: boolean; reference: string; onDone: () => void;
}) {
  return (
    <View style={styles.closed}>
      <View style={styles.tick}><HomeIcon name="safe" size={54} color="#0E8F7E" /></View>
      <Text accessibilityRole="header" style={styles.closedTitle}>{markedSafe ? 'You’re marked safe.' : state === 'resolved' ? 'Report closed.' : 'Report cancelled.'}</Text>
      <Text style={styles.closedBody}>{'Report ' + reference.slice(0, 8).toUpperCase() + ' is closed.'}</Text>
      <Pressable accessibilityRole="button" onPress={onDone} style={styles.done}>
        <Text style={styles.doneText}>Back to Home</Text>
        <View style={styles.arrow}><HomeIcon name="next" size={20} color="#fff" /></View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.38)' },
  dialog: { backgroundColor: authColors.paper, borderTopLeftRadius: 34, borderTopRightRadius: 34,
    paddingHorizontal: 22, paddingTop: 12, paddingBottom: 28, gap: 12 },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(17,17,19,0.14)' },
  dialogTitle: { fontFamily: authFonts.heading, fontSize: 28, lineHeight: 33, color: authColors.ink },
  dialogBody: { fontFamily: authFonts.body, fontSize: 15, lineHeight: 21, color: authColors.muted },
  error: { fontFamily: authFonts.semibold, color: '#A8301A', fontSize: 13, lineHeight: 18 },
  modalButton: { height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  confirm: { backgroundColor: '#E4F4EF' },
  keepTracking: { backgroundColor: authColors.ink },
  pending: { opacity: 0.6 },
  confirmText: { fontFamily: authFonts.bold, fontSize: 17, color: '#0A6B5D' },
  keepText: { fontFamily: authFonts.bold, fontSize: 17, color: '#fff' },
  closed: { ...StyleSheet.absoluteFillObject, zIndex: 10, justifyContent: 'center', alignItems: 'center',
    padding: 30, backgroundColor: '#0E8F7E' },
  tick: { width: 110, height: 110, borderRadius: 55, justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#fff', marginBottom: 26 },
  closedTitle: { fontFamily: authFonts.heading, fontSize: 42, textAlign: 'center', lineHeight: 44, color: '#fff' },
  closedBody: { fontFamily: authFonts.body, textAlign: 'center', color: '#fff', opacity: 0.85,
    fontSize: 15, marginTop: 12, marginBottom: 30 },
  done: { borderRadius: 28, backgroundColor: '#fff', minHeight: 56, width: '100%', maxWidth: 356,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 26, paddingRight: 7 },
  doneText: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 16 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: authColors.ink,
    alignItems: 'center', justifyContent: 'center' },
});
