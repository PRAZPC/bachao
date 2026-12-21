import { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { AuthReveal } from '../auth/AuthReveal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import { UserService, type EmergencyContact } from '../../app/services/api/user.service';
import { HomeIcon } from '../home/HomeIcon';
import { ProfileSheetHeader } from './ProfileSheetHeader';

type Editor = { kind: 'edit'; contact?: EmergencyContact } | { kind: 'remove'; contact: EmergencyContact };

export function ContactsSheet({ session, offline, reduced, onClose, startAdding = false }: {
  session: number; offline: boolean; reduced: boolean; onClose: () => void; startAdding?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const key = ['profile', 'contacts', session] as const;
  const list = useQuery({
    queryKey: key, queryFn: () => UserService.getEmergencyContacts(), enabled: !offline, retry: false,
  });
  const [editor, setEditor] = useState<Editor | null>(startAdding ? { kind: "edit" } : null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const scroll = useRef<ScrollView>(null);
  const listOffset = useRef(0);
  const stage = editor?.kind ?? 'list';

  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: stage === 'list' ? listOffset.current : 0, animated: false });
  }, [stage]);

  function back() {
    if (pending.current) return;
    if (!editor) onClose();
    else {
      Keyboard.dismiss();
      setEditor(null);
      setError('');
    }
  }

  function edit(contact?: EmergencyContact) {
    setName(contact?.name ?? '');
    setPhone(contact?.phone_number ?? '');
    setEditor({ kind: 'edit', contact });
    setError('');
  }

  async function apply() {
    if (offline || pending.current || !editor) return;
    const number = phone.replace(/[ -]/g, '').replace(/^\+977/, '');
    if (editor.kind === 'edit' && (!name.trim() || !/^\d{10}$/.test(number))) {
      setError(!name.trim() ? 'Enter a name. Your edits are kept.' : 'Enter a 10-digit number. Your edits are kept.');
      return;
    }
    setError('');
    setSaving(true);
    pending.current = true;
    try {
      await client.cancelQueries({ queryKey: key, exact: true });
      if (editor.kind === 'remove') {
        const id = editor.contact.id;
        await UserService.removeEmergencyContact(id);
        if (session === ApiClient.getSessionVersion()) client.setQueryData<{ contacts: EmergencyContact[] }>(key,
          current => ({ contacts: current?.contacts.filter(contact => contact.id !== id) ?? [] }));
      } else {
        const saved = await UserService.saveEmergencyContact({ name: name.trim(), phone_number: number }, editor.contact?.id);
        if (session === ApiClient.getSessionVersion()) client.setQueryData<{ contacts: EmergencyContact[] }>(key, current => {
          const contacts = current?.contacts ?? [];
          return { contacts: contacts.some(contact => contact.id === saved.id)
            ? contacts.map(contact => contact.id === saved.id ? saved : contact)
            : [...contacts, saved] };
        });
      }
      Keyboard.dismiss();
      setEditor(null);
      if (editor.contact?.id === 'primary') void client.invalidateQueries({ queryKey: ['profile', 'user', session] });
    } catch {
      setError(editor.kind === 'remove' ? 'Couldn’t remove the contact. Try again.' : 'Couldn’t save the contact. Try again.');
    } finally {
      setSaving(false);
      pending.current = false;
    }
  }

  const { gesture, slide, dismiss, closing } = useSheetDismiss(back, reduced, !saving, !editor);

  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.modalRoot}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]}>
        <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter} pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          {saving ? <View style={styles.busyGripSpace} /> : <DismissGrip gesture={gesture} label={editor ? 'Cancel changes' : 'Close Contacts'} onPress={dismiss} />}
          <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
            onScroll={stage === 'list' ? event => { listOffset.current = event.nativeEvent.contentOffset.y; } : undefined}
            scrollEventThrottle={64}>
          <AuthReveal key={stage} active reduced={reduced} delay={0} duration={190}
            initialOpacity={0.84} distance={editor ? 8 : -8} style={styles.stage}>
          <ProfileSheetHeader back={!!editor} disabled={saving} onPress={dismiss}
            title={editor?.kind === 'remove' ? `Remove ${editor.contact.name || 'contact'}?`
              : editor?.kind === 'edit' ? editor.contact ? 'Edit contact' : 'Add contact' : 'Contacts'} />
          {offline && <Text style={styles.notice}>You’re offline. Reconnect to add or edit contacts.</Text>}
          {!!error && <Text accessibilityRole="alert" style={styles.notice}>{error}</Text>}
          {editor ? (
            <>
              {editor.kind === 'edit' && <>
                <TextInput accessibilityLabel="Name" placeholder="Name" value={name} onChangeText={setName}
                  style={styles.field} editable={!saving} maxLength={100} />
                <TextInput accessibilityLabel="Phone" placeholder="Phone" value={phone} onChangeText={setPhone}
                  style={styles.field} editable={!saving} maxLength={20} keyboardType="phone-pad" />
              </>}
              <Pressable accessibilityRole="button" disabled={offline || saving} onPress={() => void apply()} style={styles.primary}>
                <Text style={styles.primaryText}>{saving ? 'Saving…' : editor.kind === 'remove' ? 'Remove' : 'Save'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={dismiss} style={styles.secondary}>
                <Text style={styles.label}>{editor.kind === 'remove' ? 'Keep' : 'Cancel'}</Text>
              </Pressable>
            </>
          ) : (
            <>
              {!offline && list.isPending && <ActivityIndicator accessibilityLabel="Loading contacts" color={authColors.red} />}
              {!offline && list.isError && <Pressable accessibilityRole="button" onPress={() => { void list.refetch(); }} style={styles.secondary}>
                <Text style={styles.label}>Couldn’t load contacts. Retry</Text>
              </Pressable>}
              {list.data && !list.data.contacts.length && <Text style={styles.caption}>No emergency contacts yet.</Text>}
              {list.data?.contacts.map(contact => (
                <View style={styles.row} key={contact.id}>
                  <HomeIcon name="profile" />
                  <View style={styles.info}>
                    <Text style={styles.label}>{contact.name || 'Emergency contact'}</Text>
                    <Text style={styles.caption}>{contact.phone_number}</Text>
                  </View>
                  <View style={styles.rowActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${contact.name || 'contact'}`}
                      accessibilityState={{ disabled: offline }} disabled={offline} onPress={() => edit(contact)}
                      android_ripple={{ color: authColors.line }} style={[styles.iconButton, offline && styles.iconDisabled]}>
                      <Pencil size={18} color={authColors.ink} strokeWidth={1.8} />
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${contact.name || 'contact'}`}
                      accessibilityState={{ disabled: offline }} disabled={offline}
                      onPress={() => { setError(''); setEditor({ kind: 'remove', contact }); }}
                      android_ripple={{ color: authColors.line }} style={[styles.iconButton, offline && styles.iconDisabled]}>
                      <Trash2 size={18} color={authColors.error} strokeWidth={1.8} />
                    </Pressable>
                  </View>
                </View>
              ))}
              {!offline && !!list.data && <Pressable accessibilityRole="button" onPress={() => edit()} style={styles.primary}>
                <Text style={styles.primaryText}>Add a contact</Text>
              </Pressable>}
            </>
          )}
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
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  caption: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 13 },
  notice: { borderRadius: 15, padding: 11, backgroundColor: '#FDF1D8', color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 13 },
  row: { borderWidth: 1, borderColor: authColors.line, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  info: { flex: 1, minWidth: 0 },
  rowActions: { flexDirection: 'row', gap: 20 },
  iconButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: authColors.soft, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center' },
  iconDisabled: { opacity: 0.45 },
  field: { paddingHorizontal: 14, minHeight: 48, borderWidth: 1, borderColor: authColors.line, borderRadius: 14, color: authColors.ink },
  primary: { minHeight: 56, borderRadius: 28, backgroundColor: authColors.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#FFFFFF', fontFamily: authFonts.bold, fontSize: 14 },
  secondary: { minHeight: 48, borderRadius: 24, backgroundColor: '#1111130F', alignItems: 'center', justifyContent: 'center' },
});
