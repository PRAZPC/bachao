import React, { useCallback, useRef } from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { ArrowRight, Building2, HandHeart, ShieldCheck, UserRound } from 'lucide-react-native';
import { AppBar, Card, ProgressBars } from '../../components/ui';
import { colors, radius, spacing, typography } from '../config/theme';
import RegistrationDraft from '../services/registrationDraft';

const roles = [
  {
    title: 'Citizen',
    description: 'Set up your profile to report emergencies and track help.',
    icon: UserRound,
    route: '/(auth)/(profile-forms)/civilian',
  },
  {
    title: 'Guardian',
    description: 'Apply to respond to emergency alerts in your community.',
    icon: ShieldCheck,
    route: '/(auth)/(profile-forms)/guardian',
  },
  {
    title: 'Volunteer',
    description: 'Apply to provide medical or logistics support.',
    icon: HandHeart,
    route: '/(auth)/(profile-forms)/volunteer-kyc',
  },
  {
    title: 'Organization',
    description: 'Apply on behalf of an NGO or emergency service provider.',
    icon: Building2,
    route: '/(auth)/(profile-forms)/organization',
  },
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
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Registration" onBack={backToDocuments} />
      <ScrollView contentContainerStyle={styles.content}>
        <ProgressBars step={2} />
        <Text accessibilityRole="header" style={styles.title}>Choose your role</Text>
        <Text style={styles.subtitle}>Choose how you want to use Bachau to open your form.</Text>
        <View style={styles.list}>
          {roles.map(({ title, description, icon: Icon, route }) => (
            <Card key={route} onPress={() => openForm(route)}>
              <View style={styles.row}>
                <View style={styles.tile}>
                  <Icon size={20} color={colors.text} strokeWidth={1.75} />
                </View>
                <View style={styles.copy}>
                  <Text style={styles.label}>{title}</Text>
                  <Text style={styles.description}>{description}</Text>
                </View>
                <ArrowRight size={18} color={colors.text3} strokeWidth={1.75} />
              </View>
            </Card>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: spacing.lg },
  title: { ...typography.titleLarge, color: colors.text, marginTop: spacing.lg },
  subtitle: { ...typography.body, color: colors.text2, marginTop: spacing.xs },
  list: { gap: spacing.sm, marginTop: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center',
  },
  copy: { flex: 1, gap: spacing.xs },
  label: { ...typography.headline, color: colors.text },
  description: { ...typography.body, color: colors.text2 },
});
