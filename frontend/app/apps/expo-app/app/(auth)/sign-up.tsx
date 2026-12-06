import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, ShieldCheck, Wifi, WifiOff } from 'lucide-react-native';
import { BeaconMark, Button, Field, StatusChip } from '../../components/ui';
import { colors, fonts, typography } from '../config/theme';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { cleanPhoneInput } from '../services/phoneInput';

const SignInScreen = () => {
  const router = useRouter();
  const { canReachInternet } = useNetworkStatus();
  const [phoneNumber, setPhoneNumber] = useState('');

  const handlePhoneChange = (text: string) => {
    setPhoneNumber(cleanPhoneInput(text));
  };

  const handleContinue = () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      return;
    }
    // Navigate to OTP screen with phone number
    router.push({
      pathname: '/(auth)/otp-verify',
      params: { phoneNumber },
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Report an emergency without signing in"
              onPress={() => router.push('/(offline)/emergency-type')}
            >
              <StatusChip
                label={canReachInternet ? 'Online' : 'Offline ready'}
                tone={canReachInternet ? 'ok' : 'warn'}
                icon={canReachInternet ? Wifi : WifiOff}
              />
            </Pressable>
          </View>

          <View style={styles.brandBlock}>
            <BeaconMark size={44} />
            <Text style={styles.brand}>Bachau</Text>
            <Text style={styles.tagline}>Emergency Sharing Response Network</Text>
          </View>

          <View style={styles.form}>
            <Field
              label="Mobile Number"
              placeholder="98XXXXXXXX"
              keyboardType="phone-pad"
              value={phoneNumber}
              onChangeText={handlePhoneChange}
              maxLength={25}
              autoFocus
              left={
                <View style={styles.codeBox}>
                  <Text style={styles.codeText}>+977</Text>
                </View>
              }
            />
            <View style={styles.helper}>
              <ShieldCheck size={14} color={colors.beaconText} strokeWidth={1.75} />
              <Text style={styles.helperText}>We will send a 6-digit code to verify your number.</Text>
            </View>

            <View style={styles.action}>
              <Button
                label="Continue"
                icon={ArrowRight}
                iconPosition="right"
                disabled={phoneNumber.length < 10}
                onPress={handleContinue}
              />
            </View>

            <Text style={styles.terms}>
              By continuing, you agree to our <Text style={styles.link}>Terms of Service</Text> and{' '}
              <Text style={styles.link}>Privacy Policy</Text>.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  brandBlock: { alignItems: 'center', marginTop: 40, marginBottom: 40, gap: 10 },
  brand: { ...typography.display, color: colors.text, fontSize: 34, lineHeight: 40 },
  tagline: { ...typography.body, color: colors.text2, textAlign: 'center' },
  form: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  codeBox: { paddingRight: 10, borderRightWidth: 1, borderRightColor: colors.border, height: 24, justifyContent: 'center' },
  codeText: { color: colors.text, fontFamily: fonts.medium, fontSize: 14 },
  helper: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  helperText: { ...typography.caption, color: colors.text2, flex: 1 },
  action: { marginTop: 24 },
  terms: { ...typography.caption, color: colors.text3, textAlign: 'center', marginTop: 16 },
  link: { color: colors.text, fontFamily: fonts.medium, textDecorationLine: 'underline' },
});

export default SignInScreen;
