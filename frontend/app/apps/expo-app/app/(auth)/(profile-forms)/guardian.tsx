import React, { useState } from 'react';
import { useRegistrationField } from '../../hooks/useRegistrationField';
import { useRoleApplicationExit } from '../../hooks/useRoleApplicationExit';
import { LeaveRoleApplication } from '../../../components/profile/LeaveRoleApplication';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { CalendarDays, ShieldCheck, Upload, User } from 'lucide-react-native';
import { Field } from '../../../components/ui';
import { RoleStatusLabel } from '../../../components/profile/RoleStatusSheet';
import {
  RoleApplicationCard, RoleApplicationChoices, RoleApplicationForm, RoleApplicationSelect as SelectBox,
  roleFormColors as colors, roleFormType as typography,
} from '../../../components/profile/RoleApplicationForm';
import { radius } from '../../config/theme';
import { authFonts } from '../../config/authTheme';
import { submitGuardianApplication } from '../../services/guardianApplication';
import { photoSizeError } from '../../services/photoLimits';

type DropdownKey = 'serviceType' | 'organization' | 'shiftPreference';

const GuardianApplicationScreen = () => {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromAccount = from === 'profile' || from === 'status';

  const [formData, setFormData] = useRegistrationField('guardian.formData', {
    fullName: '',
    age: '',
    email: '',
    serviceType: '',
    organization: '',
    zoneRegion: '',
    shiftPreference: '',
    specialization: '',
  }, fromAccount);
  const [certificateUri, setCertificateUri] = useRegistrationField<string | null>('guardian.certificateUri', null, fromAccount);
  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const applicationExit = useRoleApplicationExit(from, 'guardian', submitting, '/(online)/guardian-status');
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
      if (fromAccount) {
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
    <RoleApplicationForm title="Guardian application" description="Share your service details and credentials to apply as a verified emergency responder."
      onBack={submitting ? undefined : applicationExit.requestLeave} showRegistrationStep={!fromAccount}
      error={error} submit={{ label: 'Submit application', valid: Boolean(isFormValid()), busy: submitting, onPress: handleSubmit }}
      overlays={<>
        {dropdownVisible && (
          <RoleApplicationChoices title={getDropdownTitle()} options={getDropdownOptions()} value={currentDropdown ? formData[currentDropdown] : undefined}
            onSelect={selectOption} onClose={closeDropdown} />
        )}
        {applicationExit.confirming && <LeaveRoleApplication keep={applicationExit.keep}
          discard={applicationExit.discard} stay={applicationExit.stay} />}
      </>}>
      <View style={styles.sectionHeader}>
        <User size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>Personal Information</Text>
      </View>
      <RoleApplicationCard style={styles.fields}>
        <Field appearance="paper"
          label="Full Name *"
          accessibilityLabel="Full Name"
          placeholder="e.g. Aarav Sharma"
          value={formData.fullName}
          onChangeText={(text) => handleInputChange('fullName', text)}
        />
        <Field appearance="paper"
          label="Age *"
          accessibilityLabel="Age"
          placeholder="e.g. 28"
          keyboardType="number-pad"
          maxLength={3}
          value={formData.age}
          onChangeText={(text) => handleInputChange('age', text)}
        />
        <Field appearance="paper"
          label="Email address *"
          accessibilityLabel="Email address"
          placeholder="e.g. aarav@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={formData.email}
          onChangeText={(text) => handleInputChange('email', text)}
        />
      </RoleApplicationCard>

      <View style={styles.sectionHeader}>
        <ShieldCheck size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>Service Details</Text>
      </View>
      <RoleApplicationCard style={styles.fields}>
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
        <Field appearance="paper"
          label="Zone / Region *"
          accessibilityLabel="Zone / Region"
          placeholder="e.g. Bagmati Province, Ward 4"
          value={formData.zoneRegion}
          onChangeText={(text) => handleInputChange('zoneRegion', text)}
        />
      </RoleApplicationCard>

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
          {certificateUri ? <RoleStatusLabel label="Added" tone="ok" /> : null}
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <CalendarDays size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Logistics <Text style={styles.optional}>(Optional)</Text>
        </Text>
      </View>
      <RoleApplicationCard style={styles.fields}>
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
      </RoleApplicationCard>
    </RoleApplicationForm>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 10 },
  sectionTitle: { ...typography.headline, color: colors.text },
  optional: { ...typography.body, color: colors.text3 },
  fields: { gap: 16 },
  label: { ...typography.label, color: colors.text2, marginBottom: 8 },
  caption: { ...typography.caption, color: colors.text3 },
  pressed: { backgroundColor: colors.pressed },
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
    fontFamily: authFonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
});

export default GuardianApplicationScreen;
