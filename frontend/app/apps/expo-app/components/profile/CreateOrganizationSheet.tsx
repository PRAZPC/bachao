import { useRef, useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient, { ApiClientError } from '../../app/services/api/client';
import { OrganizationsService } from '../../app/services/api/organization.service';
import { photoSizeError } from '../../app/services/photoLimits';
import { appendImage } from '../../app/services/registrationDraft';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { ProfileSheetHeader } from './ProfileSheetHeader';

const types = ['NGO', 'Emergency service', 'Community group'] as const;
const steps = ['Details', 'Documents', 'Review'] as const;
const revealStep = FadeIn.duration(180);
type Step = 0 | 1 | 2;

export function CreateOrganizationSheet({ reduced, offline, session, onClose, onCreated }: {
  reduced: boolean; offline: boolean; session: number; onClose: () => void; onCreated: (id: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(0);
  const [name, setName] = useState('');
  const [type, setType] = useState<typeof types[number]>('NGO');
  const [area, setArea] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [acknowledged, setAcknowledged] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const areaField = useRef<TextInput>(null);
  const mutation = useRef(false);
  const destination = useRef<number>();
  const { dismiss, slide, gesture, closing } = useSheetDismiss(() => {
    if (destination.current !== undefined) onCreated(destination.current);
    else onClose();
  }, reduced, !busy, true, closeOrConfirm);

  const hasDraft = !!(name.trim() || area.trim() || photo || acknowledged || type !== 'NGO');
  function closeOrConfirm() {
    if (busy || closing) return;
    if (discard) setDiscard(false);
    else if (hasDraft) setDiscard(true);
    else dismiss();
  }

  function back() {
    if (busy || closing) return;
    Keyboard.dismiss();
    setNotice('');
    if (discard) setDiscard(false);
    else if (step > 0) setStep(step === 2 ? 1 : 0);
    else closeOrConfirm();
  }

  async function choosePhoto() {
    if (offline || busy || closing) return;
    setNotice('');
    setBusy(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
      if (picked.canceled || !picked.assets[0]) return;
      const image = picked.assets[0];
      const error = photoSizeError(image.fileSize);
      if (error || (image.mimeType && !['image/png', 'image/jpeg', 'image/jpg'].includes(image.mimeType))) {
        setNotice(error || 'Choose a JPEG or PNG photo.');
        return;
      }
      setPhoto(image.uri);
    } catch {
      setNotice('Couldn’t open your photos. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!photo || !name.trim() || !area.trim() || !acknowledged || offline || mutation.current || closing) return;
    mutation.current = true;
    setBusy(true);
    setNotice('');
    try {
      const form = new FormData();
      form.append('name', name.trim());
      form.append('organization_type', type);
      form.append('zone', area.trim());
      form.append('responsibility_acknowledged', 'true');
      await appendImage(form, 'document', photo, 'organization-registration');
      const result = await OrganizationsService.register(form);
      if (ApiClient.getSessionVersion() !== session) return;
      destination.current = result.organization_id;
      dismiss();
    } catch (error) {
      const detail = error instanceof ApiClientError ? error.data?.detail : null;
      setNotice(typeof detail === 'string' ? detail : 'Couldn’t submit the application. Try again.');
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }

  return <Modal transparent animationType="none" onRequestClose={back}>
    <GestureHandlerRootView style={styles.fill}>
      <KeyboardAvoidingView style={[styles.scrim, { paddingBottom: Math.max(10, insets.bottom) }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessible={false} onPress={closeOrConfirm} style={StyleSheet.absoluteFill} />
        <Animated.View style={[styles.sheet, slide]} entering={reduced ? undefined : sheetEnter}
          accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'}>
          <DismissGrip gesture={gesture} label="Close organization application" onPress={closeOrConfirm} />
          <View style={styles.sheetHeader}>
            <ProfileSheetHeader title={discard ? 'Discard application?' : step === 2 ? 'Review' : 'Create organization'}
              back compactBack disabled={busy} onPress={back} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingBottom: Math.max(20, insets.bottom + 6) }]}>
            {discard ? <>
              <Text style={styles.copy}>Your details and selected photo will be cleared.</Text>
              <OrganizationFormAction label="Discard application" variant="danger" onPress={dismiss} />
              <OrganizationFormAction label="Keep editing" variant="secondary" onPress={() => setDiscard(false)} />
            </> : <>
              <View style={styles.steps} accessibilityLabel={'Step ' + (step + 1) + ' of 3'}>
                {steps.map((label, index) => <View key={label} style={styles.step}>
                  <View style={[styles.progress, index < step && styles.complete]}>
                    {index === step && <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                      <Defs><LinearGradient id="org-step" x1="0%" x2="100%" y1="0%" y2="0%">
                        <Stop offset="0" stopColor={authColors.red} /><Stop offset="1" stopColor="#FC8A70" />
                      </LinearGradient></Defs>
                      <Rect width="100%" height="100%" fill="url(#org-step)" />
                    </Svg>}
                  </View>
                  <Text style={[styles.stepLabel, index === step && styles.selectedText]}>{label}</Text>
                </View>)}
              </View>
              <Animated.View key={step} entering={reduced ? undefined : revealStep} style={styles.fields}>
                {step === 0 ? <>
                  <TextInput accessibilityLabel="Organization name" value={name} onChangeText={setName}
                    placeholder="Organization name" placeholderTextColor={authColors.muted} maxLength={200}
                    returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => areaField.current?.focus()} style={styles.input} />
                  <View style={styles.options}>
                    {types.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: type === item }}
                      onPress={() => setType(item)} style={[styles.chip, type === item && styles.selected]}>
                      <Text style={[styles.label, type === item && styles.chipText]}>{item}</Text>
                    </Pressable>)}
                  </View>
                  <TextInput ref={areaField} accessibilityLabel="Area you serve" returnKeyType="done" value={area} onChangeText={setArea}
                    placeholder="Area you serve" placeholderTextColor={authColors.muted} maxLength={200} style={styles.input} />
                  <OrganizationFormAction label="Continue" disabled={!name.trim() || !area.trim()} onPress={() => { Keyboard.dismiss(); setStep(1); }} />
                </> : step === 1 ? <>
                  <View style={styles.documentCard}>
                    <Text style={styles.title}>Registration document</Text>
                    <Text style={styles.copy}>A clear photo of your registration or licence.</Text>
                    {photo && <Image accessible accessibilityLabel="Registration document preview" source={{ uri: photo }}
                      resizeMode="contain" fadeDuration={0} style={styles.preview} />}
                    <OrganizationFormAction label={photo ? 'Change photo' : 'Choose photo'} disabled={offline || busy}
                      variant={photo ? 'secondary' : undefined} onPress={() => void choosePhoto()} />
                  </View>
                  <Pressable accessibilityRole="switch" accessibilityLabel="Accept the organization terms"
                    accessibilityState={{ checked: acknowledged, disabled: busy }} disabled={busy}
                    onPress={() => setAcknowledged(value => !value)} style={styles.terms}>
                    <View style={styles.termsCopy}>
                      <Text style={styles.label}>I accept the organization terms</Text>
                      <Text style={styles.copy}>Members are verified by you.</Text>
                    </View>
                    <View style={[styles.switchTrack, acknowledged && styles.switchActive]}>
                      <View style={styles.switchThumb} />
                    </View>
                  </Pressable>
                  <Text style={styles.copy}>Bachao will review your application before arranging a verification meeting.</Text>
                  <OrganizationFormAction label="Review and submit" disabled={!photo || !acknowledged || busy}
                    onPress={() => { setNotice(''); setStep(2); }} />
                </> : <>
                  <View style={styles.review}>
                    {([[['Name', name], ['Type', type]], [['Area', area], ['Document', 'Attached']]] as const).map(row =>
                      <View key={row[0][0]} style={styles.summaryRow}>
                        {row.map(([label, value], index) => <View key={label} style={[styles.summary, index > 0 && styles.summaryDivider]}>
                          <Text style={styles.copy}>{label}</Text><Text style={styles.summaryValue}>{value}</Text>
                        </View>)}
                      </View>)}
                  </View>
                  <OrganizationFormAction label={busy ? 'Submitting…' : 'Submit for review'} disabled={offline || busy} onPress={() => void submit()} />
                </>}
              </Animated.View>
              {(offline || notice) && <Text accessibilityRole="alert" style={styles.notice}>
                {offline ? 'Reconnect to submit your application.' : notice}
              </Text>}
            </>}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  </Modal>;
}

function OrganizationFormAction({ label, disabled, onPress, variant }: {
  label: string; disabled?: boolean; onPress: () => void; variant?: 'secondary' | 'danger';
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={[styles.action, variant === 'secondary' && styles.actionSecondary,
      variant === 'danger' && styles.actionDanger, disabled && styles.actionDisabled]}>
    <Text style={[styles.actionLabel, variant === 'secondary' && styles.actionSecondaryLabel]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  termsCopy: { flexShrink: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '91%', backgroundColor: 'rgba(236,236,235,.96)', borderRadius: 34, overflow: 'hidden' },
  sheetHeader: { paddingHorizontal: 20 },
  content: { paddingHorizontal: 20, gap: 12, paddingTop: 4 },
  steps: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, gap: 5, minWidth: 0 },
  progress: { height: 7, borderRadius: 5, overflow: 'hidden', backgroundColor: authColors.line },
  complete: { backgroundColor: authColors.red },
  stepLabel: { fontSize: 12, fontFamily: authFonts.semibold, color: authColors.muted },
  fields: { gap: 12 },
  input: { minHeight: 50, borderRadius: 17, borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFBD',
    fontFamily: authFonts.body, fontSize: 14, color: authColors.ink, paddingHorizontal: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: 316, gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 24,
    borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFCB' },
  selected: { backgroundColor: authColors.ink, borderColor: authColors.ink },
  chipText: { color: authColors.white },
  selectedText: { color: '#822C1C' },
  documentCard: { borderRadius: 22, backgroundColor: authColors.white, padding: 14, gap: 10 },
  terms: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13,
    borderRadius: 20, backgroundColor: authColors.white },
  switchTrack: { width: 46, height: 28, borderRadius: 15, backgroundColor: '#D6D6D8', justifyContent: 'center', paddingHorizontal: 3 },
  switchActive: { backgroundColor: '#087263', alignItems: 'flex-end' },
  switchThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: authColors.white },
  preview: { width: '100%', height: 150, borderRadius: 16, backgroundColor: authColors.soft },
  review: { gap: 10 },
  summaryRow: { flexDirection: 'row', borderRadius: 22, overflow: 'hidden', backgroundColor: '#FFFFFFD1' },
  summary: { flex: 1, minWidth: 0, minHeight: 62, paddingHorizontal: 14, paddingVertical: 12, gap: 4 },
  summaryDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: authColors.line },
  summaryValue: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 16, lineHeight: 20 },
  action: { minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: authColors.ink, paddingHorizontal: 14 },
  actionSecondary: { backgroundColor: authColors.soft },
  actionDanger: { backgroundColor: authColors.red },
  actionDisabled: { backgroundColor: '#868686' },
  actionLabel: { color: authColors.white, fontFamily: authFonts.bold, fontSize: 14, textAlign: 'center' },
  actionSecondaryLabel: { color: authColors.ink },
  title: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 16 },
  label: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 13, lineHeight: 18 },
  copy: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 13, lineHeight: 18 },
  notice: { color: '#882F1C', fontFamily: authFonts.body, fontSize: 13 },
});
