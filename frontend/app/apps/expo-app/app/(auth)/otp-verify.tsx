import { useEffect, useRef, useState } from 'react';
import {
  Animated, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthReveal } from '../../components/auth/AuthReveal';
import { VerificationDigits } from '../../components/auth/VerificationDigits';
import { VerificationHeader } from '../../components/auth/VerificationHeader';
import { EntryButton } from '../../components/onboarding/EntryButton';
import { authColors, authFonts } from '../config/authTheme';
import { UserService } from '../services/api';
import RegistrationDraft from '../services/registrationDraft';

const emptyCode = () => ['', '', '', '', '', ''];

export default function OTPVerificationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const phoneNumber = typeof params.phoneNumber === 'string' ? params.phoneNumber : '';
  const signingUp = params.intent === 'sign-up';
  const active = useIsFocused();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();

  const [digits, setDigits] = useState(emptyCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rejected, setRejected] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const verifying = useRef(false);
  const inputRefs = useRef<(TextInput | null)[]>([]);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active || !phoneNumber) return;
    const focus = setTimeout(() => inputRefs.current[0]?.focus(), reduced ? 0 : 700);
    return () => clearTimeout(focus);
  }, [active, phoneNumber, reduced]);

  useEffect(() => {
    if (!active || !rejected || loading) return;
    const frame = requestAnimationFrame(() => inputRefs.current[0]?.focus());
    return () => cancelAnimationFrame(frame);
  }, [active, loading, rejected, retryKey]);

  const pin = digits.join('');
  const complete = /^\d{6}$/.test(pin);

  function editNumber() {
    if (verifying.current) return;
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/sign-up');
  }

  function update(next: string[]) {
    setDigits(next);
    setError('');
    setRejected(false);
  }

  function openDocuments(sessionId?: string) {
    if (!sessionId) {
      setError('Registration could not start. Try verifying again.');
      return;
    }
    RegistrationDraft.start(phoneNumber, sessionId);
    Keyboard.dismiss();
    router.push('/(auth)/document-upload');
  }

  async function verify() {
    if (verifying.current || !complete) return;
    if (!phoneNumber) {
      setError('Go back and enter your phone number.');
      return;
    }

    verifying.current = true;
    Keyboard.dismiss();
    setLoading(true);
    setError('');
    setRejected(false);
    try {
      if (signingUp) {
        const registration = await UserService.registerStep1({ phone_number: phoneNumber, otp: Number(pin) });
        openDocuments(registration.session_id);
        return;
      }

      const verification = await UserService.verifyPhone(phoneNumber, Number(pin));
      if (verification.is_new_user) {
        openDocuments(verification.session_id);
      } else {
        RegistrationDraft.clear();
        Keyboard.dismiss();
        router.replace('/(online)/home');
      }
    } catch (cause: unknown) {
      const status = (cause as { statusCode?: number })?.statusCode;
      if (status === 400) {
        setDigits(emptyCode());
        setRetryKey(key => key + 1);
        setRejected(true);
        setError("That code doesn't match. Try again or edit your number.");
        if (!reduced) {
          shake.setValue(0);
          Animated.timing(shake, { toValue: 1, duration: 400, useNativeDriver: true }).start();
        }
      } else if (status === 409 && signingUp) {
        setError('This number already has an account. Go back to sign in.');
      } else {
        setError('Could not verify your number. Check your connection and try again.');
      }
    } finally {
      verifying.current = false;
      setLoading(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.panel, { paddingTop: Math.max(64, insets.top + 32), paddingBottom: Math.max(24, insets.bottom + 12) }]}>
            <AuthReveal active={active} reduced={reduced} delay={350}>
              <VerificationHeader onBack={editNumber} disabled={loading} />
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={450} style={styles.titleBlock}>
              <Text accessibilityRole="header" style={styles.title}>Enter the code</Text>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={550} style={styles.subtitle}>
              <View style={styles.subtitleRow}>
                <Text style={styles.subtitleText}>
                  {phoneNumber ? `Sent to +977 ${phoneNumber}.` : 'Go back and enter your phone number.'}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Edit number" disabled={loading}
                  hitSlop={8} onPress={editNumber}>
                  <Text style={[styles.subtitleText, styles.edit]}>Edit number</Text>
                </Pressable>
              </View>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={650} style={styles.digits}>
              <Animated.View style={{
                transform: [{ translateX: shake.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, -8, 8, 0] }) }],
              }}>
                <VerificationDigits key={retryKey}
                  values={digits} onChange={update} inputs={inputRefs}
                  editable={!loading} rejected={rejected}
                />
              </Animated.View>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={750} style={styles.feedback}>
              <Text accessibilityRole={error ? 'alert' : undefined} style={styles.feedbackText}>{error}</Text>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={0} style={styles.action}>
              <EntryButton variant="verify" title={loading ? 'Verifying…' : 'Verify'} onPress={verify} disabled={!complete || loading} />
            </AuthReveal>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  panel: { width: '100%', maxWidth: 440, paddingHorizontal: 22 },
  titleBlock: { marginTop: 20 },
  title: {
    color: authColors.ink, fontFamily: authFonts.verifyTitle, fontSize: 34,
    lineHeight: 35.7, letterSpacing: -1.19,
  },
  subtitle: { marginTop: 8 },
  subtitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  subtitleText: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, lineHeight: 23 },
  edit: { color: authColors.red, fontFamily: authFonts.bold },
  digits: { marginTop: 22 },
  feedback: { marginTop: 6, minHeight: 22, justifyContent: 'flex-start' },
  feedbackText: {
    color: authColors.error, fontFamily: authFonts.body, fontSize: 13,
    lineHeight: 19.5, textAlign: 'center',
  },
  action: { marginTop: 14 },
});
