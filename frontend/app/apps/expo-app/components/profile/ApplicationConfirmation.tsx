import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, roleStatusText } from './RoleStatusSheet';

const applications = {
  guardian: {
    title: 'Guardian application submitted',
    detail: 'Bachao staff will review your application. Guardian alerts become available after approval.',
    statusRoute: '/(online)/guardian-status',
  },
  volunteer: {
    title: 'Volunteer application submitted',
    detail: 'Bachao staff will review your documents. You can check the decision in your volunteer application status.',
    statusRoute: '/(online)/volunteer-status',
  },
  organization: {
    title: 'Organization application submitted',
    detail: 'Bachao staff will review your organization details. Check your application status for updates and any meeting they schedule.',
    statusRoute: '/(online)/organization-status',
  },
} satisfies Record<string, { title: string; detail: string; statusRoute: Href }>;

export function ApplicationConfirmation({ role }: { role: keyof typeof applications }) {
  const router = useRouter();
  const { title, detail, statusRoute } = applications[role];

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <RoleStatusCard>
            <RoleStatusLabel label="Awaiting review" tone="warn" />
            <Text style={roleStatusText.body}>{detail}</Text>
          </RoleStatusCard>
        </View>
        <View style={styles.actions}>
          <RoleStatusAction label="View application status" onPress={() => router.replace(statusRoute)} />
          <RoleStatusAction label="Back to Home" variant="secondary" onPress={() => router.replace('/(online)/home')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, gap: 20,
    justifyContent: 'space-between' },
  summary: { gap: 16, paddingTop: 24 },
  title: { fontFamily: authFonts.heading, fontSize: 32, color: authColors.ink },
  actions: { gap: 10 },
});
