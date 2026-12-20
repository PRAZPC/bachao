import { useCallback, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VerificationHeader } from '../../components/auth/VerificationHeader';
import { AccountRoleCard } from '../../components/profile/AccountRoleCard';
import { authColors, authFonts } from '../config/authTheme';
import RegistrationDraft from '../services/registrationDraft';

const roles = [
  { role: 'citizen', label: 'Citizen', route: '/(auth)/(profile-forms)/civilian' },
  { role: 'guardian', label: 'Guardian', route: '/(auth)/(profile-forms)/guardian' },
  { role: 'volunteer', label: 'Volunteer', route: '/(auth)/(profile-forms)/volunteer-kyc' },
  { role: 'organization', label: 'Organization', route: '/(auth)/(profile-forms)/organization' },
] as const;

export default function SelectTypeScreen() {
  const router = useRouter();
  const openingForm = useRef(false);

  useFocusEffect(useCallback(() => {
    openingForm.current = false;
  }, []));

  if (!RegistrationDraft.hasSession()) {
    return <Redirect href="/(auth)/document-upload" />;
  }

  function openForm(route: (typeof roles)[number]['route']) {
    if (openingForm.current) return;
    openingForm.current = true;
    router.push(route);
  }

  function backToDocuments() {
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/document-upload');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <VerificationHeader title="Registration" step={3} onBack={backToDocuments} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>Choose your role</Text>
        <View style={styles.list}>
          {roles.map(({ role, label, route }) => (
            <Pressable key={role} accessibilityRole="button" accessibilityLabel={label} onPress={() => openForm(route)}>
              <AccountRoleCard role={role} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  header: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 12 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, paddingBottom: 36 },
  title: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 29, marginVertical: 14 },
  list: { gap: 12 },
});
