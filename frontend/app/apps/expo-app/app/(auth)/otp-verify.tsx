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
  const phoneNumber = params.phoneNumber as string;

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(30);
  const [isResendEnabled, setIsResendEnabled] = useState(false);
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

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendTimer > 0) {
      timer = setTimeout(() => {
        setResendTimer(resendTimer - 1);
      }, 1000);
    } else {
      setIsResendEnabled(true);
    }
    return () => clearTimeout(timer);
  }, [resendTimer]);

  const handleOtpChange = (text: string, index: number) => {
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

  const handleResend = () => {
    if (isResendEnabled) {
      setResendTimer(30);
      setIsResendEnabled(false);
      // Here you would typically resend OTP via API
    }
  };

  const handleSubmit = async () => {
    if (!phoneNumber) {
      setErrorMessage('Phone number missing. Go back and enter it again.');
      return;
    }
    const otpNum = parseInt(otp.join(''), 10);
    if (isNaN(otpNum)) {
      return;
    }

    setLoading(true);
    setErrorMessage('');
    try {
      const verification = await UserService.verifyPhone(phoneNumber, otpNum);
      if (verification.is_new_user) {
        RegistrationDraft.start(phoneNumber, verification.session_id || '');
        router.push('/(auth)/document-upload');
      } else {
        router.replace('/(online)/home');
      }
    } catch (error: any) {
      console.error('Verification failed:', error?.message);
      if (error?.statusCode === 400) {
        setErrorMessage(__DEV__ ? `Invalid code. In development use ${DEV_OTP}.` : 'Invalid code.');
      } else {
        setErrorMessage('Verification failed. Check that the backend is running and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const complete = otp.every((digit) => digit);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
            <AppBar onBack={() => router.back()} />

            <Text style={styles.title}>Verify Your Number</Text>
            <Text style={styles.subtitle}>Enter the 6-digit code sent to {phoneNumber || '+977...'}</Text>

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

            {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}

            <View style={styles.resendRow}>
              <Text style={styles.resendText}>Didn't receive the code? </Text>
              <Pressable accessibilityRole="button" onPress={handleResend} disabled={!isResendEnabled}>
                <Text style={[styles.resendButton, !isResendEnabled && styles.resendDisabled]}>
                  {isResendEnabled ? 'Resend' : `Resend in ${resendTimer}s`}
                </Text>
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
              <Text style={styles.helpText}>Having trouble receiving the code? Try again or contact support.</Text>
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
  resendRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  resendText: { ...typography.caption, color: colors.text2 },
  resendButton: { ...typography.caption, color: colors.text, fontFamily: fonts.semibold },
  resendDisabled: { color: colors.text3 },
  action: { marginTop: 24 },
  help: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 20 },
  helpText: { ...typography.caption, color: colors.text3, flex: 1 },
});

export default OTPVerificationScreen;
