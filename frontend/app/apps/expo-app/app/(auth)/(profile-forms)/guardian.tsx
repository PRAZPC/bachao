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
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBar } from '../../../components/ui';
import * as ImagePicker from 'expo-image-picker';
import { ArrowRight, CalendarDays, Check, ChevronDown, ShieldCheck, Upload, User, X } from 'lucide-react-native';
import { Button, Card, Field, IconButton, ProgressBars, StatusChip } from '../../../components/ui';
import { colors, fonts, radius, typography } from '../../config/theme';
import { submitGuardianApplication } from '../../services/guardianApplication';
import { photoSizeError } from '../../services/photoLimits';

type DropdownKey = 'serviceType' | 'organization' | 'shiftPreference';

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

const GuardianApplicationScreen = () => {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();

  const [formData, setFormData] = useRegistrationField('guardian.formData', {
    fullName: '',
    age: '',
    email: '',
    serviceType: '',
    organization: '',
    zoneRegion: '',
    shiftPreference: '',
    specialization: '',
  }, from === 'profile');
  const [certificateUri, setCertificateUri] = useRegistrationField<string | null>('guardian.certificateUri', null, from === 'profile');
  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const applicationExit = useRoleApplicationExit(from, 'guardian', submitting);
  const [error, setError] = useState('');

  const pickCertificate = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8 });
      if (!result.canceled) {
        const tooBig = photoSizeError(result.assets[0].fileSize);
        if (tooBig) {
          setError(tooBig);
          return;
        }
        setError('');
        setCertificateUri(result.assets[0].uri);
      }
    } catch {
      setError('Could not open the photo library.');
    }
  };

  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [currentDropdown, setCurrentDropdown] = useState<DropdownKey | null>(null);

  const organizations = [
    'Nepal Police Headquarters',
    'Kathmandu Metropolitan Police',
    'Nepal Army Medical Corps',
    'Nepal Red Cross Society',
    'Civil Aviation Authority of Nepal',
    'Department of Fire Services',
    'National Disaster Risk Reduction Center',
    'Mountain Rescue Association Nepal',
    'Emergency Medical Services Nepal',
    'Traffic Police Department',
    'Women and Children Service Center',
    'Community Police Service Center',
  ];

  const serviceTypes = [
    'Police Force',
    'Fire Department',
    'Medical - Doctor',
    'Medical - Nurse',
    'Medical - Paramedic',
    'Medical - Ambulance Driver',
    'First Responder',
    'Disaster Response',
    'Civil Defense',
    'Mountain Rescue',
  ];

  const shiftPreferences = ['Day Shift', 'Night Shift', '24/7 On-Call', 'Flexible / Volunteer'];

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const showDropdown = (type: DropdownKey) => {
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
    if (currentDropdown === 'serviceType') return serviceTypes;
    if (currentDropdown === 'organization') return organizations;
    if (currentDropdown === 'shiftPreference') return shiftPreferences;
    return [];
  };

  const getDropdownTitle = () => {
    if (currentDropdown === 'serviceType') return 'Select Emergency Service Type';
    if (currentDropdown === 'organization') return 'Select Your Organization';
    if (currentDropdown === 'shiftPreference') return 'Select Shift Preference';
    return 'Select';
  };

  const handleSubmit = async () => {
    if (submitInFlight.current || !certificateUri) return;
    const age = Number(formData.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) {
      setError('Enter your age in whole years.');
      return;
    }
    submitInFlight.current = true;
    setSubmitting(true);
    setError('');
    try {
      await submitGuardianApplication({
        name: formData.fullName,
        email: formData.email,
        age,
        certificateType: formData.serviceType,
        photoUri: certificateUri,
        organizationName: formData.organization,
        zone: formData.zoneRegion,
        shiftPreference: formData.shiftPreference,
        specialization: formData.specialization,
      });
      applicationExit.clearDraft();
      if (from === 'profile') {
        applicationExit.leave();
      } else {
        router.replace('/(auth)/(profile-forms)/application-submitted');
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
      formData.serviceType &&
      formData.organization &&
      formData.zoneRegion &&
      formData.age &&
      certificateUri
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Guardian application" onBack={submitting ? undefined : applicationExit.requestLeave} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <ProgressBars step={3} />

            <Text style={styles.title}>Guardian Application</Text>
            <Text style={styles.subtitle}>
              Join the verified responder network. Please provide your official credentials for validation.
            </Text>

            <View style={styles.sectionHeader}>
              <User size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Personal Information</Text>
            </View>
            <Card style={styles.fields}>
              <Field
                label="Full Name *"
                accessibilityLabel="Full Name"
                placeholder="e.g. Aarav Sharma"
                value={formData.fullName}
                onChangeText={(text) => handleInputChange('fullName', text)}
              />
              <Field
                label="Age *"
                accessibilityLabel="Age"
                placeholder="e.g. 28"
                keyboardType="number-pad"
                maxLength={3}
                value={formData.age}
                onChangeText={(text) => handleInputChange('age', text)}
              />
              <Field
                label="Email address *"
                accessibilityLabel="Email address"
                placeholder="e.g. aarav@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.email}
                onChangeText={(text) => handleInputChange('email', text)}
              />
            </Card>

            <View style={styles.sectionHeader}>
              <ShieldCheck size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Service Details</Text>
            </View>
            <Card style={styles.fields}>
              <SelectBox
                label="Emergency Service Type *"
                value={formData.serviceType}
                placeholder="Select Role..."
                onPress={() => showDropdown('serviceType')}
              />
              <SelectBox
                label="Organization *"
                value={formData.organization}
                placeholder="Select your organization..."
                onPress={() => showDropdown('organization')}
              />
              <Field
                label="Zone / Region *"
                accessibilityLabel="Zone / Region"
                placeholder="e.g. Bagmati Province, Ward 4"
                value={formData.zoneRegion}
                onChangeText={(text) => handleInputChange('zoneRegion', text)}
              />
            </Card>

            <View style={styles.certBlock}>
              <Text style={styles.label}>Certificate photo (JPEG or PNG, up to 5 MB) *</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={certificateUri ? 'Change photo' : 'Choose photo'}
                onPress={pickCertificate}
                style={({ pressed }) => [styles.upload, pressed && styles.pressed]}
              >
                {certificateUri ? (
                  <Image source={{ uri: certificateUri }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.thumbEmpty]}>
                    <Upload size={20} color={colors.text2} strokeWidth={1.75} />
                  </View>
                )}
                <View style={styles.flex}>
                  <Text style={styles.uploadTitle}>{certificateUri ? 'Change photo' : 'Choose photo'}</Text>
                  <Text style={styles.caption}>
                    {certificateUri ? 'Tap to pick a different photo' : 'From your photo library'}
                  </Text>
                </View>
                {certificateUri ? <StatusChip label="Added" tone="ok" icon={Check} /> : null}
              </Pressable>
            </View>

            <View style={styles.sectionHeader}>
              <CalendarDays size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>
                Logistics <Text style={styles.optional}>(Optional)</Text>
              </Text>
            </View>
            <Card style={styles.fields}>
              <SelectBox
                label="Shift Preference"
                value={formData.shiftPreference}
                placeholder="Select Preference"
                onPress={() => showDropdown('shiftPreference')}
              />
              <View>
                <Text style={styles.label}>Specialization</Text>
                <TextInput
                  accessibilityLabel="Specialization"
                  style={styles.notes}
                  placeholder="e.g. K9 Unit, Trauma Surgery, Water Rescue..."
                  placeholderTextColor={colors.text3}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  value={formData.specialization}
                  onChangeText={(text) => handleInputChange('specialization', text)}
                />
              </View>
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
            label={submitting ? 'Sending...' : 'Submit Application'}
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
  optional: { ...typography.body, color: colors.text3 },
  fields: { gap: 16 },
  label: { ...typography.label, color: colors.text2, marginBottom: 8 },
  caption: { ...typography.caption, color: colors.text3 },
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
  certBlock: { marginTop: 28 },
  upload: {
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
  uploadTitle: { ...typography.label, color: colors.text },
  notes: {
    minHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
  },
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

export default GuardianApplicationScreen;
