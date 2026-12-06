import React, { useState } from 'react';
import { Alert, Image, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ArrowRight, Check, Contact, Info, Plus, Stethoscope, UserRound } from 'lucide-react-native';
import { Button, Card, ProgressBars, StatusChip } from '../../components/ui';
import type { IconComponent } from '../../components/ui';
import { colors, fonts, radius, typography } from '../config/theme';
import RegistrationDraft from '../services/registrationDraft';

type DocKey = 'citizenshipFront' | 'citizenshipBack' | 'photo' | 'license';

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
    license: null as string | null,
  });
  const [loading] = useState(false);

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

  const handleSkip = () => {
    // Skip document upload and go to home
    Alert.alert('Skip Document Upload', 'You can upload documents later from your profile settings.', [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Skip',
        onPress: () => router.replace('/(online)/home'),
      },
    ]);
  };

  const isContinueDisabled = !documents.citizenshipFront || !documents.citizenshipBack || !documents.photo || loading;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <ProgressBars step={1} />

          <Text style={styles.title}>Submit documents</Text>
          <Text style={styles.subtitle}>Upload required documents for verification</Text>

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
            <UploadRow
              icon={Stethoscope}
              title="Professional License"
              subtitle="MBBS, Nursing, etc. (optional)"
              uri={documents.license}
              onPress={() => pickDocument('license')}
            />
          </View>

          <Card style={styles.guidelines}>
            <Info size={18} color={colors.text3} strokeWidth={1.75} />
            <Text style={styles.guidelinesText}>
              {'• Ensure documents are clear and legible\n• File size should be less than 5MB\n• Accepted formats: JPG, PNG, PDF\n• Verification may take 24-48 hours'}
            </Text>
          </Card>
        </View>
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.bottomInner}>
          <Button
            label={loading ? 'Please wait...' : 'Continue to Profile Setup'}
            icon={loading ? undefined : ArrowRight}
            iconPosition="right"
            disabled={isContinueDisabled}
            onPress={handleContinue}
          />
          <Button label="Skip for now" variant="ghost" disabled={loading} onPress={handleSkip} />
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
