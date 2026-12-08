import React, { useState, useEffect, useRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowRight, Info } from 'lucide-react-native';
import { AppBar, Button } from '../../components/ui';
import { colors, fonts, typography } from '../config/theme';
import { UserService } from '../services/api';
import RegistrationDraft from '../services/registrationDraft';
import { DEV_OTP } from '../config/devAuth';

const OTPVerificationScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const phoneNumber = typeof params.phoneNumber === 'string' ? params.phoneNumber : '';

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const verifying = useRef(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [focusIndex, setFocusIndex] = useState(-1);

  const inputRefs = useRef<Array<TextInput | null>>([]);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, []);

  const handleOtpChange = (text: string, index: number) => {
    if (!/^\d?$/.test(text)) return;
    setErrorMessage('');
    const newOtp = [...otp];
    newOtp[index] = text;
    setOtp(newOtp);

    // Auto-focus next input
    if (text && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const editNumber = () => {
    if (verifying.current) return;
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/sign-up');
  };

  const handleSubmit = async () => {
    if (verifying.current) return;
    if (!phoneNumber) {
      setErrorMessage('Phone number missing. Go back and enter it again.');
      return;
    }
    const digits = otp.join('');
    if (!/^\d{6}$/.test(digits)) {
      setErrorMessage('Enter all six digits to continue.');
      return;
    }
    const otpNum = Number(digits);
    verifying.current = true;
    setLoading(true);
    setErrorMessage('');
    try {
      const verification = await UserService.verifyPhone(phoneNumber, otpNum);
      if (verification.is_new_user) {
        if (!verification.session_id) {
          setErrorMessage('Registration could not start. Try verifying again.');
          return;
        }
        RegistrationDraft.start(phoneNumber, verification.session_id);
        router.push('/(auth)/document-upload');
      } else {
        RegistrationDraft.clear();
        router.replace('/(online)/home');
      }
    } catch (error: any) {
      console.error('Verification failed:', error?.message);
      if (error?.statusCode === 400) {
        setOtp(['', '', '', '', '', '']);
        inputRefs.current[0]?.focus();
        setErrorMessage(__DEV__ ? `Invalid code. In development use ${DEV_OTP}.` : 'That code was not accepted. Enter all six digits again.');
      } else {
        setErrorMessage('Could not verify your number. Check your connection and try again.');
      }
    } finally {
      verifying.current = false;
      setLoading(false);
    }
  };

  const complete = /^\d{6}$/.test(otp.join(''));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
            <AppBar onBack={loading ? undefined : editNumber} />

            <Text style={styles.title}>Verify Your Number</Text>
            <Text style={styles.subtitle}>{phoneNumber ? `Enter the 6-digit code for ${phoneNumber}.` : 'Go back and enter your phone number.'}</Text>

            <View style={styles.otpRow}>
              {otp.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => {
                    inputRefs.current[index] = ref;
                  }}
                  accessibilityLabel={`Digit ${index + 1} of 6`}
                  style={[
                    styles.otpInput,
                    digit ? styles.otpInputFilled : null,
                    focusIndex === index ? styles.otpInputFocused : null,
                  ]}
                  value={digit}
                  onChangeText={(text) => handleOtpChange(text, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                  onFocus={() => setFocusIndex(index)}
                  onBlur={() => setFocusIndex(-1)}
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  editable={!loading}
                />
              ))}
            </View>

            {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}

            <View style={styles.editNumberRow}>
              <Pressable accessibilityRole="button" onPress={editNumber} disabled={loading}>
                <Text style={styles.editNumberText}>Edit phone number</Text>
              </Pressable>
            </View>

            <View style={styles.action}>
              <Button
                label={loading ? 'Verifying...' : 'Verify & Continue'}
                icon={loading ? undefined : ArrowRight}
                iconPosition="right"
                disabled={!complete || loading}
                onPress={handleSubmit}
              />
            </View>

            <View style={styles.help}>
              <Info size={16} color={colors.text3} strokeWidth={1.75} />
              <Text style={styles.helpText}>SMS code delivery is unavailable in this version. If you already have a code, enter it above.</Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 32 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { ...typography.titleLarge, color: colors.text, marginTop: 8 },
  subtitle: { ...typography.body, color: colors.text2, marginTop: 4 },
  otpRow: { flexDirection: 'row', gap: 8, marginTop: 24, justifyContent: 'space-between' },
  otpInput: {
    flex: 1,
    maxWidth: 52,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.semibold,
    fontSize: 24,
    textAlign: 'center',
    paddingVertical: 0,
  },
  otpInputFilled: { borderColor: colors.text2 },
  otpInputFocused: { borderColor: colors.info, borderWidth: 2 },
  error: { ...typography.label, color: colors.beaconText, textAlign: 'center', marginTop: 16 },
  editNumberRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  editNumberText: { ...typography.caption, color: colors.text, fontFamily: fonts.semibold },
  action: { marginTop: 24 },
  help: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 20 },
  helpText: { ...typography.caption, color: colors.text3, flex: 1 },
});

export default OTPVerificationScreen;
