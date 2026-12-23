import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthReveal } from '../../components/auth/AuthReveal';
import { IdentityPhotoSlot, identityScanDuration } from '../../components/auth/IdentityPhotoSlot';
import { PhotoSourceDialog } from '../../components/auth/PhotoSourceDialog';
import { VerificationHeader } from '../../components/auth/VerificationHeader';
import { EntryButton } from '../../components/onboarding/EntryButton';
import { Button } from '../../components/ui';
import { DrawerTabs } from '../../components/ui/DrawerTabs';
import { authColors, authFonts } from '../config/authTheme';
import RegistrationDraft from '../services/registrationDraft';

const photoSlots = [
  { key: 'citizenshipFront', title: 'ID front', subtitle: 'Citizenship or licence', guide: require('../../assets/images/identity/id-card-front.png') },
  { key: 'citizenshipBack', title: 'ID back', subtitle: 'Make sure text is readable', guide: require('../../assets/images/identity/id-card-back.png') },
  { key: 'photo', title: 'Selfie', subtitle: 'Face the camera in good light', guide: require('../../assets/images/identity/selfie-guide.png') },
] as const;

type PhotoKey = typeof photoSlots[number]['key'];

const photoTabs = photoSlots.map(({ key, title }) => ({ key, label: title }));

export default function DocumentUploadScreen() {
  const router = useRouter();
  const { invalidPhoto, resumeGuestDraft } = useLocalSearchParams<{ invalidPhoto?: string; resumeGuestDraft?: string }>();
  const active = useIsFocused();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [documents, setDocuments] = useState(RegistrationDraft.getPhotos);
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState<PhotoKey | null>(null);
  const pickerOpen = useRef(false);
  const [choosing, setChoosing] = useState<PhotoKey | null>(null);
  const rejectedSlot = photoSlots.find(slot => slot.key === invalidPhoto);
  const [selectedKey, setSelectedKey] = useState<PhotoKey>(() =>
    rejectedSlot?.key ?? photoSlots.find(({ key }) => !documents[key])?.key ?? photoSlots[0].key);
  const selectedSlot = photoSlots.find(({ key }) => key === selectedKey) ?? photoSlots[0];
  const [notice, setNotice] = useState<{ message: string; error?: boolean; settings?: boolean } | null>(null);
  const [rejected, setRejected] = useState<PhotoKey | null>(() =>
    rejectedSlot && !documents[rejectedSlot.key] ? rejectedSlot.key : null);
  const visibleNotice = notice ?? (rejected === selectedKey
    ? { message: `Tap ${selectedSlot.title} to choose a JPEG or PNG. Your other photos are kept.`, error: true }
    : null);
  const choice = photoSlots.find(slot => slot.key === choosing);

  useEffect(() => {
    if (!active) return;
    const photos = RegistrationDraft.getPhotos();
    setDocuments(photos);
    if (!rejectedSlot || photos[rejectedSlot.key]) return;
    setSelectedKey(rejectedSlot.key);
    setRejected(rejectedSlot.key);
    setNotice(null);
  }, [active, rejectedSlot]);

  useEffect(() => {
    if (!scanning) return;
    const timer = setTimeout(() => setScanning(null), identityScanDuration);
    return () => clearTimeout(timer);
  }, [scanning]);

  async function pickDocument(key: PhotoKey, source: 'camera' | 'gallery') {
    if (pickerOpen.current || scanning) return;
    pickerOpen.current = true;
    setChoosing(null);
    setNotice(null);
    setPicking(true);
    const applySelection = RegistrationDraft.selectPhoto(key);
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: 'images', allowsEditing: true, aspect: key === 'photo' ? [1, 1] : [4, 3], quality: 0.8,
      };
      if (source === 'camera' && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setNotice({ message: 'Camera access is off.', error: true, settings: true });
          return;
        }
      }
      const result = await (source === 'camera'
        ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      const asset = result.canceled ? null : result.assets[0];
      if (!asset?.uri) {
        setNotice({ message: 'No photo chosen. Your other photos are kept.' });
        return;
      }
      if (asset.mimeType && !['image/jpeg', 'image/jpg', 'image/png'].includes(asset.mimeType)) {
        if (!RegistrationDraft.getPhotos()[key]) setRejected(key);
        setNotice({ message: 'Choose a JPEG or PNG image. Your other photos are kept.', error: true });
        return;
      }

      const updated = applySelection(asset.uri);
      if (updated) {
        setDocuments(updated);
        if (key === rejected) setRejected(null);
        if (!reduced) setScanning(key);
      }
    } catch {
      setNotice({ message: 'Couldn’t open the photo picker. Try again.', error: true });
    } finally {
      pickerOpen.current = false;
      setPicking(false);
    }
  }

  const bottom = Math.max(36, insets.bottom + 12);
  const busy = picking || scanning !== null;
  const selectPhoto = useCallback((key: PhotoKey) => {
    if (busy || choice || key === selectedKey) return;
    setSelectedKey(key);
    setNotice(null);
  }, [busy, choice, selectedKey]);
  const swipePhoto = useCallback((direction: number) => {
    const index = photoSlots.findIndex(({ key }) => key === selectedKey);
    const next = photoSlots[index + direction];
    if (next) selectPhoto(next.key);
  }, [selectPhoto, selectedKey]);
  const photoSwipe = useMemo(() => Gesture.Pan().enabled(!busy && !choice)
    .activeOffsetX([-22, 22]).failOffsetY([-16, 16]).maxPointers(1)
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) >= 42) runOnJS(swipePhoto)(translationX < 0 ? 1 : -1);
    }), [busy, choice, swipePhoto]);
  const photosAdded = photoSlots.filter(({ key }) => documents[key] && rejected !== key).length;
  const canContinue = !busy && photosAdded === photoSlots.length;

  if (!RegistrationDraft.hasSession()) {
    return (
      <View style={styles.screen}>
        <StatusBar style="dark" />
        <View style={[styles.panel, { paddingTop: Math.max(64, insets.top + 32) }]}>
          <Text accessibilityRole="header" style={styles.title}>Verify your number again</Text>
          <Text style={styles.subtitle}>
            Your registration session is no longer available. Verify your number to continue.
          </Text>
          <Button label="Verify again" onPress={() => {
            const phoneNumber = RegistrationDraft.getPhone();
            if (phoneNumber) router.replace({ pathname: '/(auth)/otp-verify', params: { phoneNumber, ...(resumeGuestDraft ? { resumeGuestDraft } : {}) } });
            else router.replace(resumeGuestDraft ? { pathname: '/(auth)/sign-up', params: { resumeGuestDraft } } : '/(auth)/sign-up');
          }} fullWidth />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottom + 76 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.panel, { paddingTop: Math.max(64, insets.top + 32) }]}>
          <AuthReveal duration={700} active={active} reduced={reduced} delay={0}>
            <VerificationHeader title="Verify identity" step={3} onBack={() => router.back()} />
          </AuthReveal>
          <AuthReveal duration={700} active={active} reduced={reduced} delay={0} style={styles.titleBlock}>
            <Text accessibilityRole="header" style={styles.title}>Add 3 photos</Text>
          </AuthReveal>
          <AuthReveal duration={700} active={active} reduced={reduced} delay={200} style={styles.subtitleBlock}>
            <Text style={styles.subtitle}>Guardians trust verified people. Choose each tab to add a photo.</Text>
          </AuthReveal>
          <AuthReveal duration={700} active={active} reduced={reduced} delay={200} style={styles.list}>
            <DrawerTabs items={photoTabs} selected={selectedKey} disabled={busy || !!choice} onSelect={selectPhoto} />
            <Text style={styles.progress} accessibilityLiveRegion="polite">{photosAdded} of 3 added</Text>
            <GestureDetector gesture={photoSwipe} touchAction="pan-y">
              <View style={styles.slotGroup}>
                <IdentityPhotoSlot
                  title={selectedSlot.title}
                  subtitle={selectedSlot.subtitle}
                  guide={selectedSlot.guide}
                  uri={documents[selectedKey]}
                  scanning={scanning === selectedKey}
                  rejected={rejected === selectedKey}
                  reduced={reduced}
                  disabled={busy}
                  onPress={() => Platform.OS === 'web' && !documents[selectedKey]
                    ? void pickDocument(selectedKey, 'gallery') : setChoosing(selectedKey)}
                />
                {visibleNotice && (
                  <View style={[styles.notice, visibleNotice.error && styles.noticeError]}>
                    <Text accessibilityLiveRegion="polite" style={styles.noticeText}>{visibleNotice.message}</Text>
                    {'settings' in visibleNotice && visibleNotice.settings && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => {
                      void Linking.openSettings().catch(() => setNotice({ message: 'Open Android Settings to allow camera access.', error: true }));
                    }}>
                      <Text style={styles.settings}>Open settings</Text>
                    </Pressable>}
                  </View>
                )}
              </View>
            </GestureDetector>
          </AuthReveal>
        </View>
      </ScrollView>
      <View pointerEvents="box-none" style={[styles.footer, { bottom }]}>
        <AuthReveal duration={700} active={active} reduced={reduced} delay={200} style={styles.footerContent}>
          <EntryButton
            title="Continue"
            variant="identity"
            disabled={!canContinue}
            onPress={() => {
              if (canContinue) router.push(resumeGuestDraft ? { pathname: '/(auth)/profile-setup', params: { resumeGuestDraft } } : '/(auth)/profile-setup');
            }}
          />
        </AuthReveal>
      </View>
      {choice && <PhotoSourceDialog title={choice.title} replacing={!!documents[choice.key]} reduced={reduced}
        onCamera={() => { void pickDocument(choice.key, 'camera'); }}
        onGallery={() => { void pickDocument(choice.key, 'gallery'); }}
        onClose={() => setChoosing(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  scroll: { flexGrow: 1, alignItems: 'center' },
  panel: { width: '100%', maxWidth: 440, alignSelf: 'center', paddingHorizontal: 22 },
  titleBlock: { marginTop: 20 },
  title: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 34, lineHeight: 35.7, letterSpacing: -1.19 },
  subtitleBlock: { marginTop: 8 },
  subtitle: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, lineHeight: 21 },
  list: { marginTop: 22, gap: 12 },
  progress: { color: authColors.muted, fontFamily: authFonts.semibold, fontSize: 13, lineHeight: 18 },
  slotGroup: { gap: 8 },
  notice: { backgroundColor: '#FDF1D8', padding: 11, borderRadius: 15, gap: 8, flexDirection: 'row', alignItems: 'center' },
  noticeError: { backgroundColor: '#FBE1DA' },
  noticeText: { flex: 1, fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 13 },
  settings: { fontFamily: authFonts.bold, color: authColors.error, fontSize: 13, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  footerContent: { width: '100%', maxWidth: 440, paddingHorizontal: 24 },
});
