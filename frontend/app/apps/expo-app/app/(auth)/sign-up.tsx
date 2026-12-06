// @ts-nocheck

import React, { useState } from 'react';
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
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const SignInScreen = () => {
  const router = useRouter();
  const { canReachInternet } = useNetworkStatus();
  const [phoneNumber, setPhoneNumber] = useState('');

  const handlePhoneChange = (text) => {
    // Keep digits only; a pasted +977 / 00977 country code is dropped.
    let digits = text.replace(/\D/g, '');
    if (digits.length >= 15 && digits.startsWith('00977')) digits = digits.slice(2);
    if (digits.length >= 13 && digits.startsWith('977')) digits = digits.slice(3);
    setPhoneNumber(digits.slice(0, 10));
  };

  const handleContinue = () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      // You could add a toast/alert here
      return;
    }
    // Navigate to OTP screen with phone number
    router.push({
      pathname: '/(auth)/otp-verify',
      params: { phoneNumber }
    });
  };

  // Background Pattern Component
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
          <View style={styles.contentWrapper}>
            {/* Top Section */}
            <View style={styles.topSection}>
              {/* Offline Mode Indicator */}
              <TouchableOpacity
                style={styles.offlineIndicator}
                onPress={() => router.push('/(offline)/emergency-type')}
                activeOpacity={0.7}
              >
                <MaterialIcons
                  name={canReachInternet ? 'wifi' : 'wifi-off'}
                  size={wp('4.5%')}
                  color="#16a34a"
                />
                <Text style={styles.offlineText}>
                  {canReachInternet ? 'Online' : 'Offline Ready'}
                </Text>
              </TouchableOpacity>

              {/* Logo */}
              <View style={styles.logoContainer}>
                <Text style={styles.logoText}>Bachau</Text>
                <Text style={styles.tagline}>
                  Emergency Sharing Response Network
                </Text>
              </View>
            </View>

            {/* Form Section */}
            <View style={styles.formSection}>
              {/* Phone Number Input */}
              <View style={styles.inputContainer}>
                <Text style={styles.label}>Mobile Number</Text>

                <View style={styles.inputWrapper}>
                  {/* Country Code & Flag */}
                  <View style={styles.countryCode}>
                    <Text style={styles.flag}>🇳🇵</Text>
                    <Text style={styles.codeText}>+977</Text>
                  </View>

                  {/* Phone Number Field */}
                  <TextInput
                    style={styles.phoneInput}
                    placeholder="98XXXXXXXX"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="phone-pad"
                    value={phoneNumber}
                    onChangeText={handlePhoneChange}
                    maxLength={25}
                    autoFocus
                  />
                </View>

                {/* Helper Text */}
                <View style={styles.helperText}>
                  <MaterialIcons
                    name="verified-user"
                    size={wp('3.5%')}
                    color="#FF4D4D"
                  />
                  <Text style={styles.helperTextContent}>
                    We will send a 6-digit code to verify your number.
                  </Text>
                </View>
              </View>

              {/* Action Buttons */}
              <View style={styles.actionContainer}>
                {/* Continue Button */}
                <TouchableOpacity
                  style={styles.continueButton}
                  onPress={handleContinue}
                  activeOpacity={0.95}
                >
                  <View style={styles.buttonOverlay} />
                  <Text style={styles.buttonText}>Continue</Text>
                  <MaterialIcons
                    name="arrow-forward"
                    size={wp('5%')}
                    color="#FFFFFF"
                    style={styles.buttonIcon}
                  />
                </TouchableOpacity>

                {/* Terms & Legal */}
                <View style={styles.termsContainer}>
                  <Text style={styles.termsText}>
                    By continuing, you agree to our{' '}
                    <Text style={styles.linkText}>Terms of Service</Text>{' '}
                    and{' '}
                    <Text style={styles.linkText}>Privacy Policy</Text>.
                  </Text>
                </View>
              </View>
            </View>
          </View>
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
    justifyContent: 'space-between',
    paddingTop: hp('2.5%'),
    paddingBottom: hp('3%'),
    paddingHorizontal: wp('6%'),
  },
  topSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: hp('5%'),
  },
  offlineIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    borderWidth: 1,
    borderColor: '#F3F4F6',
    borderRadius: wp('50%'),
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.8%'),
    marginBottom: hp('3%'),
  },
  offlineText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: wp('1.5%'),
  },
  logoContainer: {
    alignItems: 'center',
  },
  logoText: {
    fontFamily: 'PublicSans_900Black_Italic',
    fontSize: wp('15%'),
    color: '#141414',
    transform: [{ skewX: '-5deg' }],
    textShadowColor: 'rgba(0, 0, 0, 0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
    letterSpacing: -1,
  },
  tagline: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: '#6B7280',
    marginTop: hp('0.5%'),
    letterSpacing: -0.5,
  },
  formSection: {
    width: '100%',
    marginBottom: hp('2%'),
  },
  inputContainer: {
    marginBottom: hp('4%'),
  },
  label: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.5%'),
    color: '#141414',
    marginBottom: hp('1%'),
    marginLeft: wp('1%'),
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: 'transparent',
    height: hp('8%'),
    overflow: 'hidden',
  },
  countryCode: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('4%'),
    height: '100%',
    borderRightWidth: 1,
    borderRightColor: '#E5E7EB',
  },
  flag: {
    fontSize: wp('6%'),
    marginRight: wp('2%'),
  },
  codeText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#141414',
  },
  phoneInput: {
    flex: 1,
    height: '100%',
    backgroundColor: 'transparent',
    paddingHorizontal: wp('4%'),
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4.5%'),
    color: '#141414',
    letterSpacing: 0.5,
  },
  helperText: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: hp('1%'),
    paddingHorizontal: wp('1%'),
  },
  helperTextContent: {
    fontFamily: 'NotoSans_400Regular',
    fontSize: wp('3%'),
    color: '#6B7280',
    marginLeft: wp('1.5%'),
    flex: 1,
  },
  actionContainer: {
    marginTop: hp('2%'),
  },
  continueButton: {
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
    overflow: 'hidden',
  },
  buttonOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FF4D4D',
    opacity: 0,
  },
  buttonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  buttonIcon: {
    marginLeft: wp('2%'),
  },
  termsContainer: {
    marginTop: hp('3%'),
    paddingHorizontal: wp('4%'),
  },
  termsText: {
    fontFamily: 'NotoSans_400Regular',
    fontSize: wp('2.75%'),
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: hp('2.2%'),
  },
  linkText: {
    color: '#141414',
    textDecorationLine: 'underline',
    textDecorationColor: '#D1D5DB',
  }
});

export default SignInScreen;