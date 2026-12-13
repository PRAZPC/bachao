import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthReveal } from '../../components/auth/AuthReveal';
import { IdentityPhotoSlot, identityScanDuration } from '../../components/auth/IdentityPhotoSlot';
import { VerificationHeader } from '../../components/auth/VerificationHeader';
import { EntryButton } from '../../components/onboarding/EntryButton';
import { Button } from '../../components/ui';
import { authColors, authFonts } from '../config/authTheme';
import RegistrationDraft from '../services/registrationDraft';

const photoSlots = [
  { key: 'citizenshipFront', title: 'ID front', subtitle: 'Citizenship or licence', guide: require('../../assets/images/identity/id-card-front.png') },
  { key: 'citizenshipBack', title: 'ID back', subtitle: 'Make sure text is readable', guide: require('../../assets/images/identity/id-card-back.png') },
  { key: 'photo', title: 'Selfie', subtitle: 'Face the camera in good light', guide: require('../../assets/images/identity/selfie-guide.png') },
] as const;

type PhotoKey = typeof photoSlots[number]['key'];

export default function DocumentUploadScreen() {
  const router = useRouter();
  const active = useIsFocused();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [documents, setDocuments] = useState(RegistrationDraft.getPhotos);
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState<PhotoKey | null>(null);
  const pickerOpen = useRef(false);

  useEffect(() => {
    if (!scanning) return;
    const timer = setTimeout(() => setScanning(null), identityScanDuration);
    return () => clearTimeout(timer);
  }, [scanning]);

  async function pickDocument(key: PhotoKey) {
    if (pickerOpen.current || scanning) return;
    pickerOpen.current = true;
    setPicking(true);
    const applySelection = RegistrationDraft.selectPhoto(key);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: key === 'photo' ? [1, 1] : [4, 3],
        quality: 0.8,
      });
      if (result.canceled || !result.assets[0]?.uri) return;

      const updated = applySelection(result.assets[0].uri);
      if (updated) {
        setDocuments(updated);
        if (!reduced) setScanning(key);
      }
    } catch {
      Alert.alert('Error', 'Failed to pick image');
    } finally {
      pickerOpen.current = false;
      setPicking(false);
    }
  }

  const bottom = Math.max(36, insets.bottom + 12);
  const busy = picking || scanning !== null;
  const canContinue = !busy && photoSlots.every(({ key }) => documents[key]);

  if (!RegistrationDraft.hasSession()) {
    return (
      <View style={styles.screen}>
        <StatusBar style="dark" />
        <View style={[styles.panel, { paddingTop: Math.max(64, insets.top + 32) }]}>
          <Text accessibilityRole="header" style={styles.title}>Verify your number again</Text>
          <Text style={styles.subtitle}>
            Your registration session is no longer available. Verify your number to continue.
          </Text>
          <Button label="Return to phone verification"
            onPress={() => router.replace('/(auth)/sign-up')} fullWidth />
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
            <Text style={styles.subtitle}>Guardians trust verified people. Tap each to add.</Text>
          </AuthReveal>
          <AuthReveal duration={700} active={active} reduced={reduced} delay={200} style={styles.list}>
            {photoSlots.map(({ key, ...slot }) => (
              <IdentityPhotoSlot
                key={key}
                {...slot}
                uri={documents[key]}
                scanning={scanning === key}
                reduced={reduced}
                disabled={busy}
                onPress={() => pickDocument(key)}
              />
            ))}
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
              if (canContinue) router.push('/(auth)/user-type-select');
            }}
          />
        </AuthReveal>
      </View>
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
  footer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  footerContent: { width: '100%', maxWidth: 440, paddingHorizontal: 24 },
});
