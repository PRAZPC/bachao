import { useEffect, useRef, useState } from 'react';
import {
  Animated, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useIsFocused } from 'expo-router';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthReveal } from '../../components/auth/AuthReveal';
import { VerificationDigits } from '../../components/auth/VerificationDigits';
import { VerificationHeader } from '../../components/auth/VerificationHeader';
import { EntryButton } from '../../components/onboarding/EntryButton';
import { authColors, authFonts } from '../config/authTheme';
import { usePhoneCode } from '../hooks/usePhoneCode';
import { UserService } from '../services/api';
import RegistrationDraft from '../services/registrationDraft';

export default function OTPVerificationScreen() {
  const params = useLocalSearchParams();
  const phoneNumber = typeof params.phoneNumber === 'string' ? params.phoneNumber : '';
  return <VerifyPhone key={phoneNumber} phoneNumber={phoneNumber} signingUp={params.intent === 'sign-up'}
    resumeGuestDraft={typeof params.resumeGuestDraft === 'string' ? params.resumeGuestDraft : undefined} />;
}

function VerifyPhone({ phoneNumber, signingUp, resumeGuestDraft }: { phoneNumber: string; signingUp: boolean; resumeGuestDraft?: string }) {
  const router = useRouter();
  const active = useIsFocused();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { delivery, sending, sendFailure, seconds, expired, send, expire } = usePhoneCode(phoneNumber);

  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rejected, setRejected] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const verifying = useRef(false);
  const inputRef = useRef<TextInput>(null);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active || !phoneNumber) return;
    // A slow code request must not block keyboard focus on the first tap.
    const focus = setTimeout(() => inputRef.current?.focus(), reduced ? 0 : 700);
    return () => clearTimeout(focus);
  }, [active, phoneNumber, reduced]);

  useEffect(() => {
    if (!active || !rejected || loading) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [active, loading, rejected, retryKey]);

  const complete = /^\d{6}$/.test(pin);
  const ready = !!delivery && !expired && !sending;
  const needsCode = !!phoneNumber && !sending && (!delivery || expired);
  const feedback = sendFailure === 'connection'
    ? 'Can’t reach Bachao. Check your connection and tap Send again.'
    : sendFailure ? 'We couldn’t send the code. Check your number or try again.'
    : expired ? 'That code expired. Request a new one.' : error;
  const sendLabel = seconds > 0 ? 'Resend code in 0:' + String(seconds).padStart(2, '0')
    : sendFailure ? 'Send again' : expired ? 'Send a new code' : 'Resend code';

  async function resend() {
    if (sending || seconds > 0 || loading) return;
    setError('');
    if (await send()) {
      // Only a replacement challenge invalidates a previously entered code.
      if (delivery) setPin('');
      setRejected(false);
      inputRef.current?.focus();
    }
  }

  function editNumber() {
    if (verifying.current) return;
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace(resumeGuestDraft ? { pathname: '/(auth)/sign-up', params: { resumeGuestDraft } } : '/(auth)/sign-up');
  }

  function update(next: string) {
    setPin(next);
    setError('');
    setRejected(false);
  }

  async function openDocuments(sessionId?: string, expiresAt?: string) {
    if (!sessionId) {
      setError('Registration could not start. Try verifying again.');
      return;
    }
    await RegistrationDraft.startVerified(phoneNumber, sessionId, expiresAt);
    Keyboard.dismiss();
    router.push(resumeGuestDraft ? { pathname: '/(auth)/document-upload', params: { resumeGuestDraft } } : '/(auth)/document-upload');
  }

  async function verify() {
    if (verifying.current || !complete || !ready || !delivery) return;

    verifying.current = true;
    Keyboard.dismiss();
    setLoading(true);
    setError('');
    setRejected(false);
    try {
      if (signingUp) {
        const registration = await UserService.registerStep1({
          phone_number: phoneNumber, otp: Number(pin), challenge_id: delivery.id,
        });
        await openDocuments(registration.session_id, registration.session_expires_at);
        return;
      }

      const verification = await UserService.verifyPhone(phoneNumber, Number(pin), delivery.id);
      if (verification.is_new_user) {
        await openDocuments(verification.session_id, verification.session_expires_at);
      } else {
        RegistrationDraft.clear();
        Keyboard.dismiss();
        router.replace(resumeGuestDraft ? { pathname: '/(online)/home', params: { resumeGuestDraft } } : '/(online)/home');
      }
    } catch (cause: unknown) {
      const status = (cause as { statusCode?: number })?.statusCode;
      if (status === 410) {
        setPin('');
        expire();
      } else if (status === 400) {
        setPin('');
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
                  {delivery ? 'Sent to +977 ' + phoneNumber + '.' : phoneNumber
                    ? '+977 ' + phoneNumber : 'Go back and enter your phone number.'}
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
                  value={pin} onChange={update} input={inputRef}
                  editable={!!phoneNumber && !loading} rejected={rejected}
                />
              </Animated.View>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={750} style={styles.feedback}>
              <Text accessibilityRole={feedback ? 'alert' : undefined} style={styles.feedbackText}>{feedback}</Text>
            </AuthReveal>
            <AuthReveal active={active} reduced={reduced} delay={0} style={styles.action}>
              <EntryButton variant="verify"
                title={sending ? 'Sending code…' : needsCode ? sendLabel : loading ? 'Verifying…' : 'Verify'}
                onPress={needsCode ? resend : verify}
                disabled={loading || (needsCode ? seconds > 0 : !complete || !ready)} />
              {!!phoneNumber && !sending && !needsCode && (
                <Pressable accessibilityRole="button" onPress={resend} disabled={seconds > 0 || loading}
                  accessibilityState={{ disabled: seconds > 0 || loading }} style={styles.resend}>
                  <Text style={[styles.resendText, seconds > 0 && styles.resendDisabled]}>{sendLabel}</Text>
                </Pressable>
              )}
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
  resend: { minHeight: 48, alignSelf: 'center', paddingHorizontal: 16, justifyContent: 'center' },
  resendText: { color: authColors.red, fontFamily: authFonts.bold, fontSize: 13, textAlign: 'center' },
  resendDisabled: { color: authColors.muted },
});
