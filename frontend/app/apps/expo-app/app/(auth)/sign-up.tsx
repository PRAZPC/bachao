import { useLayoutEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Keyboard, KeyboardAvoidingView, Platform,
  ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthReturnScreen } from '../../components/auth/AuthReturnScreen';
import { SignInEntrance } from '../../components/auth/SignInEntrance';
import { EmergencyEntryCard } from '../../components/auth/EmergencyEntryCard';
import { SignInHeader } from '../../components/auth/SignInHeader';
import { EntryButton } from '../../components/onboarding/EntryButton';
import { Wave } from '../../components/onboarding/Wave';
import { authColors, authFonts } from '../config/authTheme';
import { cleanPhoneInput } from '../services/phoneInput';

export default function SignInScreen() {
  const router = useRouter();
  const { resumeGuestDraft } = useLocalSearchParams<{ resumeGuestDraft?: string }>();
  const active = useIsFocused();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const panelWidth = Math.min(width, 440);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [returning, setReturning] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [showSignUp, setShowSignUp] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [canvas, setCanvas] = useState({ width, height });
  const visited = useRef(false);
  const signUp = useRef(false);
  const moving = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wipe = useRef<Animated.CompositeAnimation | null>(null);
  const rise = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => {
    if (!active) {
      if (visited.current) setReturning(true);
      return;
    }
    visited.current = true;
    signUp.current = false;
    moving.current = false;
    rise.setValue(0);
    drift.setValue(0);
    setLeaving(false);
    setShowSignUp(false);
    return () => {
      clearTimeout(noticeTimer.current);
      wipe.current?.stop();
    };
  }, [active, drift, rise]);

  function chooseSignUp() {
    if (moving.current) return;
    signUp.current = true;
    setShowSignUp(true);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setShowSignUp(false), 2200);
  }

  function openCode() {
    if (phoneNumber.length !== 10 || moving.current) return;
    moving.current = true;
    Keyboard.dismiss();

    const navigate = () => router.push({
      pathname: '/(auth)/otp-verify',
      params: { phoneNumber, ...(resumeGuestDraft ? { resumeGuestDraft } : {}), ...(signUp.current ? { intent: 'sign-up' } : {}) },
    });

    if (reduced) {
      navigate();
      return;
    }

    setLeaving(true);
    wipe.current = Animated.parallel([
      Animated.timing(rise, {
        toValue: 1, duration: 900, easing: Easing.bezier(0.5, 0.05, 0.25, 1), useNativeDriver: false,
      }),
      Animated.timing(drift, { toValue: 900 / 1100, duration: 900, easing: Easing.linear, useNativeDriver: false }),
    ]);
    wipe.current.start(({ finished }) => {
      if (finished) navigate();
    });
  }

  return (
    <AuthReturnScreen
      active={active}
      animate={returning && !reduced}
      style={styles.screen}
      onLayout={({ nativeEvent: { layout } }) => setCanvas({ width: layout.width, height: layout.height })}
    >
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.flex} contentContainerStyle={styles.scroll}>
          <View style={[styles.panel, { width: panelWidth }]}>
            <SignInHeader
              width={panelWidth} top={Math.max(54, insets.top + 20)}
              active={active} reduced={reduced} returning={returning} onSignUp={chooseSignUp}
            />
            <View style={styles.form}>
              <SignInEntrance active={active} reduced={reduced || returning} delay={590}>
                <Text style={styles.label}>Phone number</Text>
              </SignInEntrance>
              <SignInEntrance active={active} reduced={reduced || returning} delay={670}>
                <View style={[styles.field, phoneFocused && styles.fieldFocused]}>
                  <Text style={styles.prefix}>+977</Text>
                  <TextInput
                    accessibilityLabel="Phone number"
                    autoComplete="tel-national"
                    keyboardType="phone-pad"
                    returnKeyType="go"
                    style={styles.input}
                    value={phoneNumber}
                    onChangeText={(text) => setPhoneNumber(cleanPhoneInput(text))}
                    onFocus={() => setPhoneFocused(true)}
                    onBlur={() => setPhoneFocused(false)}
                    onSubmitEditing={openCode}
                    editable={!leaving}
                  />
                </View>
              </SignInEntrance>
              <SignInEntrance active={active} reduced={reduced || returning} delay={750} style={styles.action}>
                <EntryButton variant="send-code" title="Send code" onPress={openCode} disabled={phoneNumber.length !== 10 || leaving} />
              </SignInEntrance>
              <SignInEntrance active={active} reduced={reduced || returning} delay={830} style={styles.help}>
                <Text style={styles.label}>
                  We'll text you a 6-digit code. No password needed.
                </Text>
              </SignInEntrance>
            </View>
            <SignInEntrance
              active={active} reduced={reduced || returning} delay={910}
              style={[styles.footer, { paddingBottom: Math.max(34, insets.bottom + 14) }]}
            >
              <EmergencyEntryCard onPress={() => router.push('/(offline)/emergency-type')} />
            </SignInEntrance>
            {showSignUp && (
              <View pointerEvents="none" style={styles.notice}>
                <Text accessibilityRole="alert" style={styles.noticeText}>Creating a new account</Text>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {leaving && (
        <View style={StyleSheet.absoluteFill} pointerEvents="auto">
          <Wave width={canvas.width} height={canvas.height} rise={rise} drift={drift} color={authColors.paper} />
        </View>
      )}
    </AuthReturnScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.dark },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  panel: { flexGrow: 1, backgroundColor: authColors.dark },
  form: { paddingHorizontal: 22, marginTop: 76 },
  label: {
    color: authColors.darkMuted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 18, textAlign: 'center',
  },
  field: {
    marginTop: 6, minHeight: 50, borderRadius: 25, backgroundColor: authColors.darkField,
    borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  fieldFocused: { borderColor: authColors.darkFocus },
  prefix: { color: authColors.darkMuted, fontFamily: authFonts.semibold, fontSize: 14, lineHeight: 21 },
  input: {
    flex: 1, minWidth: 0, color: authColors.white, fontFamily: authFonts.semibold, fontSize: 16,
    letterSpacing: 0.32, minHeight: 42, paddingHorizontal: 0, paddingVertical: 0,
  },
  action: { marginTop: 16 },
  help: { marginTop: 22 },
  footer: { marginTop: 'auto', paddingHorizontal: 22, paddingTop: 32 },
  notice: {
    position: 'absolute', top: 108, left: 16, right: 16, borderRadius: 22, zIndex: 2,
    paddingVertical: 14, paddingHorizontal: 18, backgroundColor: authColors.ink,
  },
  noticeText: { color: authColors.white, fontFamily: authFonts.semibold, fontSize: 14, lineHeight: 21 },
});
