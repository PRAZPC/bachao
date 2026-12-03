import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Animated,
  ActivityIndicator
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { UserService } from '../services/api';
import { RegisterStep1Response } from '../services/api/types';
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

    // Auto-submit if all fields are filled
    if (newOtp.every(digit => digit !== '') && index === 5) {
      // Optional: Auto submit here
      // handleSubmit();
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

  const BackgroundPattern = () => (
    <Svg
      height="100%"
      width="100%"
      style={StyleSheet.absoluteFillObject}
      opacity={0.4}
    >
      <Defs>
        <Pattern
          id="pattern"
          patternUnits="userSpaceOnUse"
          width={wp('6.4%')}
          height={hp('2.8%')}
        >
          <Circle
            cx={wp('0.8%')}
            cy={hp('0.8%')}
            r={wp('0.4%')}
            fill="#e5e5e5"
          />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#pattern)" />
    </Svg>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <BackgroundPattern />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.contentWrapper, { opacity: fadeAnim }]}>
            {/* Back Button */}
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <MaterialIcons
                name="arrow-back"
                size={wp('6%')}
                color="#141414"
              />
            </TouchableOpacity>

            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>Verify Your Number</Text>
              <Text style={styles.subtitle}>
                Enter the 6-digit code sent to {phoneNumber || '+977...'}
              </Text>
            </View>

            {/* OTP Inputs */}
            <View style={styles.otpContainer}>
              {otp.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={ref => (inputRefs.current[index] = ref)}
                  style={[
                    styles.otpInput,
                    digit && styles.otpInputFilled,
                  ]}
                  value={digit}
                  onChangeText={text => handleOtpChange(text, index)}
                  onKeyPress={e => handleKeyPress(e, index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  editable={!loading}
                />
              ))}
            </View>

            {errorMessage ? (
              <Text style={{ color: '#DC2626', textAlign: 'center', marginBottom: 12 }}>
                {errorMessage}
              </Text>
            ) : null}

            {/* Resend Code */}
            <View style={styles.resendContainer}>
              <Text style={styles.resendText}>
                Didn't receive the code?{' '}
              </Text>
              <TouchableOpacity
                onPress={handleResend}
                disabled={!isResendEnabled}
              >
                <Text
                  style={[
                    styles.resendButton,
                    !isResendEnabled && styles.resendButtonDisabled,
                  ]}
                >
                  {isResendEnabled ? 'Resend' : `Resend in ${resendTimer}s`}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionContainer}>
              <TouchableOpacity
                style={[
                  styles.verifyButton,
                  (!otp.every(digit => digit) || loading) && styles.verifyButtonDisabled,
                ]}
                onPress={handleSubmit}
                disabled={!otp.every(digit => digit) || loading}
                activeOpacity={0.95}
              >
                {loading ? (
                  <Text style={styles.verifyButtonText}>Verifying...</Text>
                ) : (
                  <>
                    <Text style={styles.verifyButtonText}>Verify & Continue</Text>
                    <MaterialIcons
                      name="arrow-forward"
                      size={wp('5%')}
                      color="#FFFFFF"
                      style={styles.buttonIcon}
                    />
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Help Text */}
            <View style={styles.helpContainer}>
              <MaterialIcons
                name="info"
                size={wp('4%')}
                color="#6B7280"
              />
              <Text style={styles.helpText}>
                Having trouble receiving the code? Try again or contact support.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  contentWrapper: {
    flex: 1,
    maxWidth: wp('90%'),
    alignSelf: 'center',
    width: '100%',
    paddingTop: hp('4%'),
    paddingBottom: hp('3%'),
    paddingHorizontal: wp('6%'),
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: hp('3%'),
  },
  header: {
    alignItems: 'center',
    marginBottom: hp('6%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('7%'),
    color: '#141414',
    marginBottom: hp('1%'),
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'NotoSans_400Regular',
    fontSize: wp('4%'),
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: hp('3%'),
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: hp('4%'),
  },
  otpInput: {
    width: wp('12%'),
    height: wp('14%'),
    backgroundColor: '#F7F7F7',
    borderRadius: wp('3%'),
    borderWidth: 2,
    borderColor: '#E5E7EB',
    textAlign: 'center',
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('6%'),
    color: '#141414',
  },
  otpInputFilled: {
    backgroundColor: '#FFFFFF',
    borderColor: '#141414',
    shadowColor: '#141414',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  resendContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: hp('6%'),
  },
  resendText: {
    fontFamily: 'NotoSans_400Regular',
    fontSize: wp('3.5%'),
    color: '#6B7280',
  },
  resendButton: {
    fontFamily: 'NotoSans_600SemiBold',
    fontSize: wp('3.5%'),
    color: '#141414',
    textDecorationLine: 'underline',
  },
  resendButtonDisabled: {
    color: '#9CA3AF',
  },
  actionContainer: {
    marginBottom: hp('4%'),
  },
  verifyButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: '#141414',
    borderRadius: wp('4%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  verifyButtonDisabled: {
    backgroundColor: '#9CA3AF',
    opacity: 0.7,
  },
  verifyButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  buttonIcon: {
    marginLeft: wp('2%'),
  },
  helpContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    borderRadius: wp('3%'),
    padding: wp('4%'),
    marginTop: hp('2%'),
  },
  helpText: {
    fontFamily: 'NotoSans_400Regular',
    fontSize: wp('3.2%'),
    color: '#6B7280',
    marginLeft: wp('3%'),
    flex: 1,
    lineHeight: hp('2.5%'),
  },
});

export default OTPVerificationScreen;