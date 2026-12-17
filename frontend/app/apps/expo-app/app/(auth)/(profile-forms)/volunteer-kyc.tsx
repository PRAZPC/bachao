import React, { useState } from 'react';
import { useRegistrationField } from '../../hooks/useRegistrationField';
import { useRoleApplicationExit } from '../../hooks/useRoleApplicationExit';
import { LeaveRoleApplication } from '../../../components/profile/LeaveRoleApplication';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBar } from '../../../components/ui';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Check,
  ChevronDown,
  FileText,
  Folder,
  Plus,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from 'lucide-react-native';
import { Button, Card, Field, IconButton, ProgressBars, StatusChip } from '../../../components/ui';
import type { IconComponent } from '../../../components/ui';
import { colors, fonts, radius, typography } from '../../config/theme';
import { submitVolunteerApplication } from '../../services/volunteerApplication';
import { photoSizeError } from '../../services/photoLimits';
import RegistrationDraft from '../../services/registrationDraft';

function SelectBox({
  label,
  value,
  placeholder,
  onPress,
}: {
  label: string;
  value: string;
  placeholder: string;
  onPress: () => void;
}) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'not selected'}`}
        onPress={onPress}
        style={({ pressed }) => [styles.select, pressed && styles.pressed]}
      >
        <Text style={[styles.selectText, !value && styles.selectPlaceholder]} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <ChevronDown size={16} color={colors.text3} strokeWidth={1.75} />
      </Pressable>
    </View>
  );
}

function DocRow({
  title,
  subtitle,
  emptyText,
  icon: Icon,
  uri,
  required,
  onPress,
}: {
  title: string;
  subtitle: string;
  emptyText: string;
  icon: IconComponent;
  uri: string | null;
  required?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${uri ? 'added, tap to change' : 'not added, tap to upload'}`}
      onPress={onPress}
      style={({ pressed }) => [styles.docRow, pressed && styles.pressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Icon size={20} color={colors.text2} strokeWidth={1.75} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={styles.docTitle}>
          {title}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
        <Text style={styles.caption}>{subtitle}</Text>
        <Text style={styles.caption}>{uri ? 'Tap to change' : emptyText}</Text>
      </View>
      {uri ? <StatusChip label="Added" tone="ok" icon={Check} /> : null}
    </Pressable>
  );
}

const VolunteerKYCScreen = () => {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();

  const [formData, setFormData] = useRegistrationField('volunteer-kyc.formData', {
    fullName: '',
    email: '',
    phoneNumber: '',
    licenseNumber: '',
    specialization: '',
    yearsOfExperience: '',
    organization: '',
  }, from === 'profile');

  const [documents, setDocuments] = useRegistrationField('volunteer-kyc.documents', {
    medicalId: null as string | null,
    policeId: null as string | null,
    certifications: null as string | null,
    profilePhoto: null as string | null,
    additionalCert1: null as string | null,
    additionalCert2: null as string | null,
  }, from === 'profile');

  const [ownerAge, setOwnerAge] = useRegistrationField('volunteer-kyc.ownerAge', '', from === 'profile');
  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const applicationExit = useRoleApplicationExit(from, 'volunteer-kyc', submitting);
  const [error, setError] = useState('');
  // Mid sign-up the account is created together with the application, which needs the age.
  const needsAge = RegistrationDraft.hasSession();
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [currentDropdown, setCurrentDropdown] = useState<'specialization' | 'yearsOfExperience' | null>(null);

  const specializations = [
    'Medical - Doctor',
    'Medical - Nurse',
    'Medical - Paramedic',
    'Medical - Ambulance Driver',
    'Police Officer',
    'Firefighter',
    'First Responder',
    'Disaster Response',
    'Mountain Rescue',
    'Civil Defense',
    'Search & Rescue',
    'Emergency Management',
  ];

  const experienceYears = ['Less than 1 year', '1-2 years', '3-5 years', '5-10 years', '10+ years'];

  const pickDocument = async (type: keyof typeof documents) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled) {
        const tooBig = photoSizeError(result.assets[0].fileSize);
        if (tooBig) {
          setError(tooBig);
          return;
        }
        setError('');
        setDocuments((prev) => ({
          ...prev,
          [type]: result.assets[0].uri,
        }));
      }
    } catch {
      alert('Failed to pick image');
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const showDropdown = (type: 'specialization' | 'yearsOfExperience') => {
    setCurrentDropdown(type);
    setDropdownVisible(true);
  };

  const closeDropdown = () => setDropdownVisible(false);

  const selectOption = (value: string) => {
    if (currentDropdown) {
      handleInputChange(currentDropdown, value);
    }
    setDropdownVisible(false);
    setCurrentDropdown(null);
  };

  const getDropdownOptions = () => {
    if (currentDropdown === 'specialization') return specializations;
    if (currentDropdown === 'yearsOfExperience') return experienceYears;
    return [];
  };

  const getDropdownTitle = () => {
    if (currentDropdown === 'specialization') return 'Select Specialization';
    if (currentDropdown === 'yearsOfExperience') return 'Select Years of Experience';
    return 'Select';
  };

  const handleSubmit = async () => {
    if (submitInFlight.current || !isFormValid()) return;
    let age: number | undefined;
    if (needsAge) {
      age = Number(ownerAge);
      if (!Number.isInteger(age) || age < 1 || age > 120) {
        setError('Enter your age in whole years.');
        return;
      }
    }
    submitInFlight.current = true;
    setSubmitting(true);
    setError('');
    try {
      await submitVolunteerApplication({
        ownerName: formData.fullName,
        ownerEmail: formData.email,
        ownerAge: age,
        licenseNumber: formData.licenseNumber,
        specialization: formData.specialization,
        yearsOfExperience: formData.yearsOfExperience,
        organization: formData.organization,
        phone: formData.phoneNumber,
        documents,
      });
      applicationExit.clearDraft();
      if (from === 'profile') {
        router.replace('/(online)/volunteer-status');
      } else {
        router.replace('/(auth)/(profile-forms)/v-application-submitted');
      }
    } catch (e: any) {
      const detail = e?.data?.detail;
      setError(typeof detail === 'string' ? detail : e?.message || 'Could not send your application.');
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  const isFormValid = () => {
    return (
      formData.fullName &&
      formData.email &&
      formData.phoneNumber &&
      formData.licenseNumber &&
      formData.specialization &&
      documents.profilePhoto &&
      (!needsAge || ownerAge)
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Volunteer application" onBack={submitting ? undefined : applicationExit.requestLeave} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <ProgressBars step={3} />

            <Text style={styles.title}>Volunteer Verification</Text>
            <Text style={styles.subtitle}>
              Complete your KYC to join the verified responder network
            </Text>

            <View style={styles.sectionHeader}>
              <User size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Personal Details</Text>
            </View>
            <Card style={styles.fields}>
              <Field
                label="Full Name *"
                accessibilityLabel="Full Name"
                placeholder="e.g. Dr. Aarav Sharma"
                value={formData.fullName}
                onChangeText={(text) => handleInputChange('fullName', text)}
              />
              <Field
                label="Email Address *"
                accessibilityLabel="Email Address"
                placeholder="name@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.email}
                onChangeText={(text) => handleInputChange('email', text)}
              />
              <Field
                label="Phone Number *"
                accessibilityLabel="Phone Number"
                placeholder="+977 98XXXXXXX"
                keyboardType="phone-pad"
                value={formData.phoneNumber}
                onChangeText={(text) => handleInputChange('phoneNumber', text)}
              />
              {needsAge && (
                <Field
                  label="Age *"
                  accessibilityLabel="Age"
                  placeholder="Your age in years"
                  keyboardType="number-pad"
                  value={ownerAge}
                  onChangeText={setOwnerAge}
                />
              )}
            </Card>

            <View style={styles.sectionHeader}>
              <Briefcase size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Professional Details</Text>
            </View>
            <Card style={styles.fields}>
              <Field
                label="License/Certification Number *"
                accessibilityLabel="License/Certification Number"
                placeholder="e.g. MBBS-12345, NMC-67890"
                value={formData.licenseNumber}
                onChangeText={(text) => handleInputChange('licenseNumber', text)}
              />
              <SelectBox
                label="Specialization *"
                value={formData.specialization}
                placeholder="Select Specialization"
                onPress={() => showDropdown('specialization')}
              />
              <SelectBox
                label="Years of Experience"
                value={formData.yearsOfExperience}
                placeholder="Select Experience"
                onPress={() => showDropdown('yearsOfExperience')}
              />
              <Field
                label="Organization/Affiliation"
                accessibilityLabel="Organization/Affiliation"
                placeholder="e.g. Teaching Hospital, Red Cross Nepal"
                value={formData.organization}
                onChangeText={(text) => handleInputChange('organization', text)}
              />
            </Card>

            <View style={styles.sectionHeader}>
              <Folder size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Required Documents</Text>
            </View>
            <Text style={styles.sectionNote}>
              Upload clear images of your official documents. All documents will be verified.
            </Text>
            <View style={styles.docList}>
              <DocRow
                title="Profile Photo"
                subtitle="Clear front-facing photo for identification"
                emptyText="Tap to upload photo"
                icon={User}
                uri={documents.profilePhoto}
                required
                onPress={() => pickDocument('profilePhoto')}
              />
              <DocRow
                title="Medical ID/License"
                subtitle="Doctor, Nurse, Paramedic license"
                emptyText="Tap to upload document"
                icon={Stethoscope}
                uri={documents.medicalId}
                onPress={() => pickDocument('medicalId')}
              />
              <DocRow
                title="Police ID / Badge"
                subtitle="Official identification (if applicable)"
                emptyText="Tap to upload document"
                icon={BadgeCheck}
                uri={documents.policeId}
                onPress={() => pickDocument('policeId')}
              />
              <DocRow
                title="Other Certifications"
                subtitle="Firefighter, First Responder, Disaster Management"
                emptyText="Tap to upload certificates"
                icon={Award}
                uri={documents.certifications}
                onPress={() => pickDocument('certifications')}
              />
            </View>

            <View style={styles.sectionHeader}>
              <Plus size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>
                Additional Certifications <Text style={styles.optional}>(Optional)</Text>
              </Text>
            </View>
            <View style={styles.docList}>
              <DocRow
                title="Additional Certificate 1"
                subtitle="Any other relevant certification"
                emptyText="Tap to upload certificate"
                icon={FileText}
                uri={documents.additionalCert1}
                onPress={() => pickDocument('additionalCert1')}
              />
              <DocRow
                title="Additional Certificate 2"
                subtitle="Any other relevant certification"
                emptyText="Tap to upload certificate"
                icon={FileText}
                uri={documents.additionalCert2}
                onPress={() => pickDocument('additionalCert2')}
              />
            </View>

            <Card style={styles.noteCard}>
              <ShieldCheck size={20} color={colors.beaconText} strokeWidth={1.75} />
              <Text style={[styles.caption, styles.flex]}>
                Your documents will be verified within <Text style={styles.bold}>24-48 hours</Text>.
                You will receive a notification once verification is complete.
              </Text>
            </Card>
          </View>
        </ScrollView>

        <View style={styles.bottom}>
          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Button
            label={submitting ? 'Sending...' : 'Submit for Verification'}
            icon={ArrowRight}
            iconPosition="right"
            disabled={!isFormValid() || submitting}
            onPress={handleSubmit}
          />
        </View>
      </KeyboardAvoidingView>

      <Modal visible={dropdownVisible} transparent animationType="fade" onRequestClose={closeDropdown}>
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeDropdown} accessibilityRole="button" accessibilityLabel="Close" />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{getDropdownTitle()}</Text>
              <IconButton icon={X} onPress={closeDropdown} accessibilityLabel="Close" size={36} />
            </View>
            <FlatList
              data={getDropdownOptions()}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const selected = currentDropdown ? formData[currentDropdown] === item : false;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => selectOption(item)}
                    style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                  >
                    <Text style={styles.optionText}>{item}</Text>
                    {selected ? <Check size={18} color={colors.text} strokeWidth={2} /> : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
      {applicationExit.confirming && <LeaveRoleApplication keep={applicationExit.keep}
        discard={applicationExit.discard} stay={applicationExit.stay} />}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
  },
  flex: { flex: 1 },
  scrollContent: { paddingBottom: 24 },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  title: { ...typography.titleLarge, color: colors.text, marginTop: 20 },
  subtitle: { ...typography.body, color: colors.text2, marginTop: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28, marginBottom: 12 },
  sectionTitle: { ...typography.headline, color: colors.text },
  sectionNote: { ...typography.body, color: colors.text2, marginBottom: 12 },
  optional: { ...typography.body, color: colors.text3 },
  fields: { gap: 16 },
  label: { ...typography.label, color: colors.text2, marginBottom: 8 },
  caption: { ...typography.caption, color: colors.text3 },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  star: { color: colors.beaconText },
  pressed: { backgroundColor: colors.pressed },
  select: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectText: { ...typography.body, color: colors.text, flex: 1 },
  selectPlaceholder: { color: colors.text3 },
  docList: { gap: 12 },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  thumb: { width: 48, height: 48, borderRadius: radius.sm },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  docTitle: { ...typography.label, color: colors.text },
  noteCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 28 },
  bottom: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.bg,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  error: { ...typography.body, color: colors.beaconText, marginBottom: 8 },
  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.surface1,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  sheetTitle: { ...typography.headline, color: colors.text, flex: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  optionText: { ...typography.body, color: colors.text, flex: 1 },
});

export default VolunteerKYCScreen;
