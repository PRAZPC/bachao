import React, { useState } from 'react';
import { Alert, Image, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ArrowRight, Check, Contact, Info, Plus, UserRound } from 'lucide-react-native';
import { AppBar, Button, Card, ProgressBars, StatusChip } from '../../components/ui';
import type { IconComponent } from '../../components/ui';
import { colors, fonts, radius, typography } from '../config/theme';
import RegistrationDraft from '../services/registrationDraft';

type DocKey = 'citizenshipFront' | 'citizenshipBack' | 'photo';

const CITIZENSHIP_SIDES = [
  { key: 'citizenshipFront', title: 'Citizenship Card - Front', subtitle: 'Front side (required)' },
  { key: 'citizenshipBack', title: 'Citizenship Card - Back', subtitle: 'Back side (required)' },
] as const;

function UploadRow({
  icon: Icon,
  title,
  subtitle,
  uri,
  onPress,
}: {
  icon: IconComponent;
  title: string;
  subtitle: string;
  uri: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${uri ? 'Added, tap to replace' : 'Tap to add'}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, !uri && styles.rowEmpty, pressed && styles.rowPressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.thumb} />
      ) : (
        <View style={styles.thumbEmpty}>
          <Icon size={20} color={colors.text2} strokeWidth={1.75} />
        </View>
      )}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      {uri ? <StatusChip label="Added" tone="ok" icon={Check} /> : <Plus size={20} color={colors.text2} strokeWidth={1.75} />}
    </Pressable>
  );
}

const DocumentUploadScreen = () => {
  const router = useRouter();

  const [documents, setDocuments] = useState({
    citizenshipFront: null as string | null,
    citizenshipBack: null as string | null,
    photo: null as string | null,
  });

  const pickDocument = async (type: DocKey) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled) {
        setDocuments((prev) => ({
          ...prev,
          [type]: result.assets[0].uri,
        }));
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleContinue = () => {
    RegistrationDraft.setPhotos({
      citizenshipFront: documents.citizenshipFront,
      citizenshipBack: documents.citizenshipBack,
      userPhoto: documents.photo,
    });
    router.push('/(auth)/user-type-select');
  };

  const isContinueDisabled = !documents.citizenshipFront || !documents.citizenshipBack || !documents.photo;

  if (!RegistrationDraft.hasSession()) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
        <View style={styles.scrollContent}>
          <Text accessibilityRole="header" style={styles.title}>Verify your number again</Text>
          <Text style={styles.subtitle}>
            Your registration session is no longer available. Verify your number to continue.
          </Text>
          <Button label="Return to phone verification"
            onPress={() => router.replace('/(auth)/sign-up')} fullWidth />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <AppBar title="Registration" onBack={() => router.back()} />
          <ProgressBars step={1} />

          <Text style={styles.title}>Add your identity photos</Text>
          <Text style={styles.subtitle}>Add all three photos to continue. Tap an added photo to replace it.</Text>

          <View style={styles.list}>
            {CITIZENSHIP_SIDES.map((side) => (
              <UploadRow
                key={side.key}
                icon={Contact}
                title={side.title}
                subtitle={side.subtitle}
                uri={documents[side.key]}
                onPress={() => pickDocument(side.key)}
              />
            ))}
            <UploadRow
              icon={UserRound}
              title="Profile Photo"
              subtitle="Clear front-facing photo (required)"
              uri={documents.photo}
              onPress={() => pickDocument('photo')}
            />
          </View>

          <Card style={styles.guidelines}>
            <Info size={18} color={colors.text3} strokeWidth={1.75} />
            <Text style={styles.guidelinesText}>
              Choose clear photos with all document edges visible and the text easy to read.
            </Text>
          </Card>
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.bottomInner}>
          <Button
            label="Continue to role selection"
            icon={ArrowRight}
            iconPosition="right"
            disabled={isContinueDisabled}
            onPress={handleContinue}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 190 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  title: { ...typography.titleLarge, color: colors.text, marginTop: 16 },
  subtitle: { ...typography.body, color: colors.text2, marginTop: 4 },
  list: { gap: 8, marginTop: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surface1,
  },
  rowEmpty: { borderStyle: 'dashed', borderColor: colors.border, backgroundColor: 'transparent' },
  rowPressed: { backgroundColor: colors.surface2 },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surface2 },
  thumbEmpty: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { ...typography.label, color: colors.text },
  rowSubtitle: { ...typography.caption, color: colors.text2 },
  guidelines: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 16 },
  guidelinesText: { ...typography.caption, color: colors.text2, flex: 1, lineHeight: 18 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  bottomInner: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 4 },
});

export default DocumentUploadScreen;
