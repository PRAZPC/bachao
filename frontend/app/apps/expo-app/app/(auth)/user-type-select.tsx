import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRight, Building2, Check, HandHeart, Info, ShieldCheck, UserRound } from 'lucide-react-native';
import { Button, Card } from '../../components/ui';
import type { IconComponent } from '../../components/ui';
import { colors, radius, typography } from '../config/theme';

type RoleOption = { id: string; title: string; description: string; icon: IconComponent };

const userTypes: RoleOption[] = [
  { id: 'citizen', title: 'Citizen', description: 'I need safety alerts and emergency assistance.', icon: UserRound },
  { id: 'guardian', title: 'Guardian', description: 'I am part of a local community response unit.', icon: ShieldCheck },
  { id: 'volunteer', title: 'Volunteer', description: 'I am a verified medical or logistics volunteer.', icon: HandHeart },
  { id: 'organization', title: 'Organization', description: 'We are a verified NGO or emergency service provider.', icon: Building2 },
];

const SelectTypeScreen = () => {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<string>('');

  const handleContinue = () => {
    if (selectedType === 'citizen') {
      router.push({ pathname: '/(auth)/(profile-forms)/civilian' });
    } else if (selectedType === 'organization') {
      router.push({ pathname: '/(auth)/(profile-forms)/organization' });
    } else if (selectedType === 'guardian') {
      router.push({ pathname: '/(auth)/(profile-forms)/guardian' });
    } else if (selectedType === 'volunteer') {
      router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc' });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.progress}>
            <View style={[styles.bar, styles.barOn]} />
            <View style={[styles.bar, styles.barOn]} />
            <View style={styles.bar} />
          </View>

          <Text style={styles.title}>Choose your role</Text>
          <Text style={styles.subtitle}>
            To provide the best emergency support, we need to know how you fit into the network.
          </Text>

          <View style={styles.grid}>
            {userTypes.map((type) => {
              const selected = selectedType === type.id;
              const Icon = type.icon;
              return (
                <Card
                  key={type.id}
                  onPress={() => setSelectedType(type.id)}
                  style={[styles.roleCard, selected && styles.roleCardSelected]}
                >
                  <View style={styles.tile}>
                    <Icon size={20} color={colors.text} strokeWidth={1.75} />
                  </View>
                  <View>
                    <Text style={styles.cardTitle}>{type.title}</Text>
                    <Text style={styles.cardDescription}>{type.description}</Text>
                  </View>
                  {selected ? (
                    <View style={styles.check}>
                      <Check size={12} color={colors.bg} strokeWidth={2.5} />
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>

          <Card style={styles.info}>
            <Info size={18} color={colors.text3} strokeWidth={1.75} />
            <View style={styles.infoText}>
              <Text style={styles.cardTitle}>Why this matters</Text>
              <Text style={styles.cardDescription}>
                Your role determines your access to the offline mesh network during outages.
              </Text>
            </View>
          </Card>
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.bottomInner}>
          <Button
            label="Confirm & Continue"
            icon={ArrowRight}
            iconPosition="right"
            disabled={!selectedType}
            onPress={handleContinue}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 120 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  progress: { flexDirection: 'row', gap: 4, marginBottom: 16 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.strong },
  barOn: { backgroundColor: colors.text },
  title: { ...typography.titleLarge, color: colors.text },
  subtitle: { ...typography.body, color: colors.text2, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20 },
  roleCard: { flexGrow: 1, flexBasis: '45%', minHeight: 156, justifyContent: 'space-between', gap: 12, padding: 14 },
  roleCardSelected: { borderWidth: 2, borderColor: colors.text, padding: 13 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { ...typography.headline, color: colors.text },
  cardDescription: { ...typography.caption, color: colors.text2, marginTop: 2 },
  check: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 16 },
  infoText: { flex: 1 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, backgroundColor: colors.bg },
  bottomInner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
});

export default SelectTypeScreen;
