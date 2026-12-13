import React from 'react';
import { SafeAreaView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Hourglass, House } from 'lucide-react-native';
import { Button, Card } from '../../../components/ui';
import { colors, typography } from '../../config/theme';

const ApplicationSubmittedScreen = () => {
  const router = useRouter();

  const handleGoHome = () => {
    router.push('/(online)/home');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <View style={styles.content}>
        <View style={styles.ring} accessibilityElementsHidden importantForAccessibility="no">
          <Check size={48} color={colors.ok} strokeWidth={2} />
        </View>

        <Text style={styles.title}>Application Submitted!</Text>
        <Text style={styles.description}>Your guardian application has been sent. A staff admin will review it.</Text>

        <Card style={styles.status}>
          <Hourglass size={22} color={colors.warn} strokeWidth={1.75} />
          <View style={styles.statusText}>
            <Text style={styles.statusTitle}>Waiting for approval</Text>
            <Text style={styles.statusBody}>
              Until an admin approves it you cannot take alerts. The status is shown on your profile.
            </Text>
          </View>
        </Card>
      </View>

      <View style={styles.bottom}>
        <View style={styles.bottomInner}>
          <Button label="Go to Home" icon={House} iconPosition="right" onPress={handleGoHome} />
          <Button label="View Status on Profile" variant="ghost" onPress={() => router.push('/(online)/account-details')} />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 64, width: '100%', maxWidth: 520, alignSelf: 'center' },
  ring: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 4,
    borderColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: { ...typography.titleLarge, color: colors.text, textAlign: 'center', marginTop: 24 },
  description: { ...typography.body, color: colors.text2, textAlign: 'center', marginTop: 8 },
  status: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 28 },
  statusText: { flex: 1 },
  statusTitle: { ...typography.headline, color: colors.text },
  statusBody: { ...typography.caption, color: colors.text2, marginTop: 2 },
  bottom: { paddingHorizontal: 20, paddingBottom: 24 },
  bottomInner: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 4 },
});

export default ApplicationSubmittedScreen;
