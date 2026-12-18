import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { AuthReveal } from '../auth/AuthReveal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import { UserService } from '../../app/services/api/user.service';
import type { UserProfile } from '../../app/services/api/types';
import { HomeIcon } from '../home/HomeIcon';

const groups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
type Details = Pick<UserProfile, 'blood_group' | 'medical_allergies' | 'medical_conditions'>;

export function MedicalIdSheet({ details, offline, reduced, onSave, onClose }: {
  details: Details;
  offline: boolean;
  reduced: boolean;
  onSave: (value: Details) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [blood, setBlood] = useState(details.blood_group || '');
  const [allergies, setAllergies] = useState(details.medical_allergies || '');
  const [conditions, setConditions] = useState(details.medical_conditions || '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const empty = !(details.blood_group || details.medical_allergies || details.medical_conditions);

  function back() {
    if (pending.current) return;
    if (!editing) return onClose();
    setBlood(details.blood_group || '');
    setAllergies(details.medical_allergies || '');
    setConditions(details.medical_conditions || '');
    setFailed(false);
    setEditing(false);
  }

  async function save() {
    if (offline || pending.current) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      onSave(await UserService.saveMedicalId({ blood_group: blood || null, allergies, conditions }));
      setEditing(false);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const { gesture, slide, dismiss, closing } = useSheetDismiss(back, reduced, !saving, !editing);

  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.modalRoot}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter} pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          {saving ? <View style={styles.busyGripSpace} /> : <DismissGrip gesture={gesture} label={editing ? 'Cancel changes' : 'Close Medical ID'} onPress={dismiss} />}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AuthReveal key={editing ? 'edit' : 'details'} active reduced={reduced} delay={0} duration={190}
            initialOpacity={0.84} distance={editing ? 8 : -8} style={styles.stage}>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={dismiss} style={styles.back}>
              <HomeIcon name="back" />
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>Medical ID</Text>
          </View>
          {editing ? (
            <>
              <Text style={styles.caption}>Blood group</Text>
              <View style={styles.chips}>
                {groups.map(group => (
                  <Pressable key={group} accessibilityRole="button" accessibilityState={{ selected: blood === group }}
                    disabled={saving} onPress={() => setBlood(blood === group ? '' : group)}
                    style={[styles.chip, blood === group && styles.selected]}>
                    <Text style={[styles.label, blood === group && styles.white]}>{group}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput accessibilityLabel="Allergies" value={allergies} onChangeText={setAllergies}
                placeholder="Allergies" placeholderTextColor={authColors.muted} maxLength={500}
                editable={!saving} multiline style={styles.field} />
              <TextInput accessibilityLabel="Conditions" value={conditions} onChangeText={setConditions}
                placeholder="Conditions" placeholderTextColor={authColors.muted} maxLength={500}
                editable={!saving} multiline style={styles.field} />
              <Text style={styles.caption}>These details are private to your account.</Text>
            </>
          ) : (
            <>
              {empty && <Text style={styles.notice}>Nothing added yet.</Text>}
              <View style={styles.summary}>
                <View style={styles.cell}><Text style={styles.caption}>Blood</Text><Text style={styles.label}>{blood || 'Not set'}</Text></View>
                <View style={styles.cell}><Text style={styles.caption}>Allergies</Text><Text style={styles.label}>{allergies || 'Not set'}</Text></View>
              </View>
              {!!conditions && <View style={styles.summary}>
                <View style={styles.cell}><Text style={styles.caption}>Conditions</Text><Text style={styles.label}>{conditions}</Text></View>
              </View>}
            </>
          )}
          {(offline || failed) && <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {offline ? 'Reconnect to edit Medical ID.' : 'Couldn’t save changes. Try again.'}
          </Text>}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: offline || saving, busy: saving }}
            disabled={offline || saving} style={[styles.action, (offline || saving) && styles.disabled]}
            onPress={() => editing ? void save() : setEditing(true)}>
            <Text style={[styles.label, styles.white]}>{saving ? 'Saving…' : editing ? 'Save' : empty ? 'Add details' : 'Edit'}</Text>
          </Pressable>
          </AuthReveal>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  busyGripSpace: { height: 26 },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { flexGrow: 0, width: '100%', maxWidth: 520, maxHeight: '90%', borderRadius: 32, backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 22, paddingTop: 6 },
  stage: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 22 },
  caption: { fontFamily: authFonts.semibold, color: authColors.muted, fontSize: 12 },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: authColors.line, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 13 },
  selected: { backgroundColor: authColors.ink },
  white: { color: '#FFFFFF' },
  field: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 42, borderWidth: 1, borderColor: authColors.line,
    borderRadius: 14, fontFamily: authFonts.body, color: authColors.ink },
  notice: { borderRadius: 15, padding: 11, backgroundColor: '#FDF1D8', color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 13 },
  summary: { flexDirection: 'row', borderWidth: 1, borderColor: authColors.line, borderRadius: 22 },
  cell: { flex: 1, padding: 12, gap: 4 },
  action: { minHeight: 56, borderRadius: 28, backgroundColor: authColors.ink, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
});
