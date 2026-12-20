import React, { useState } from 'react';
import { useRegistrationField } from '../../hooks/useRegistrationField';
import { useRoleApplicationExit } from '../../hooks/useRoleApplicationExit';
import { LeaveRoleApplication } from '../../../components/profile/LeaveRoleApplication';
import {
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Building2, Contact, Info, ShieldCheck, Upload } from 'lucide-react-native';
import { Field } from '../../../components/ui';
import { RoleStatusLabel } from '../../../components/profile/RoleStatusSheet';
import {
  RoleApplicationCard, RoleApplicationChoices, RoleApplicationForm, RoleApplicationSelect as SelectBox,
  roleFormColors as colors, roleFormType as typography,
} from '../../../components/profile/RoleApplicationForm';
import { radius } from '../../config/theme';
import { authFonts } from '../../config/authTheme';
import { submitOrganizationApplication } from '../../services/organizationApplication';
import { photoSizeError } from '../../services/photoLimits';
import RegistrationDraft from '../../services/registrationDraft';

const OrganizationRegistrationScreen = () => {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromAccount = from === 'profile' || from === 'status';

  const [formData, setFormData] = useRegistrationField('organization.formData', {
    organizationName: '',
    organizationType: '',
    zoneDistrictMunicipality: '',
    primaryContactName: '',
    primaryContactPhone: '',
    officialEmail: '',
    publicPrivate: true, // true = Public, false = Private
    staffCount: '',
    shiftHours: '',
    specialization: '',
    emergencyVehicles: '',
    additionalDetails: '',
  }, fromAccount);

  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [documentUri, setDocumentUri] = useRegistrationField<string | null>('organization.documentUri', null, fromAccount);
  const [ownerAge, setOwnerAge] = useRegistrationField('organization.ownerAge', '', fromAccount);
  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const applicationExit = useRoleApplicationExit(from, 'organization', submitting, '/(online)/organization-status');
  const [error, setError] = useState('');
  // Mid sign-up the account is created together with the application, which needs the age.
  const needsAge = RegistrationDraft.hasSession();
  const [currentDropdown, setCurrentDropdown] = useState<'organizationType' | null>(null);

  const organizationTypes = [
    'Police Station',
    'Fire Station',
    'Hospital',
    'Medical Center',
    'Disaster Management Office',
    'Local Government Office',
    'Civil Defense',
    'Ambulance Service',
    'NGO Emergency Unit',
    'Emergency Command Center',
    'Search & Rescue Unit',
    'Blood Bank',
    'Trauma Center',
    'Emergency Helpline',
    'Disaster Response Team',
    'Community Health Center',
    'Emergency Dispatch Center',
    'Red Cross Unit',
    'Mountain Rescue',
    'Flood Response Unit',
  ];

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const showOrganizationTypeDropdown = () => {
    setCurrentDropdown('organizationType');
    setDropdownVisible(true);
  };

  const closeDropdown = () => setDropdownVisible(false);

  const selectOrganizationType = (value: string) => {
    handleInputChange('organizationType', value);
    setDropdownVisible(false);
    setCurrentDropdown(null);
  };

  const pickDocument = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8 });
      if (!result.canceled) {
        const tooBig = photoSizeError(result.assets[0].fileSize);
        if (tooBig) {
          setError(tooBig);
          return;
        }
        setError('');
        setDocumentUri(result.assets[0].uri);
      }
    } catch {
      setError('Could not open the photo library.');
    }
  };

  const handleSubmit = async () => {
    if (submitInFlight.current || !documentUri) return;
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
      await submitOrganizationApplication({
        ownerName: formData.primaryContactName,
        ownerEmail: formData.officialEmail,
        ownerAge: age,
        organizationName: formData.organizationName,
        organizationType: formData.organizationType,
        documentUri,
        zone: formData.zoneDistrictMunicipality,
        isPublic: formData.publicPrivate,
        staffCount: formData.staffCount,
        shiftHours: formData.shiftHours,
        specialization: formData.specialization,
        emergencyVehicles: formData.emergencyVehicles,
        additionalDetails: formData.additionalDetails,
        contactPhone: formData.primaryContactPhone,
      });
      applicationExit.clearDraft();
      if (from === 'status') {
        applicationExit.leave();
      } else if (fromAccount) {
        router.replace('/(online)/organization-status');
      } else {
        router.replace('/(auth)/(profile-forms)/contact-soon');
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
      formData.organizationName &&
      formData.organizationType &&
      formData.zoneDistrictMunicipality &&
      formData.primaryContactName &&
      formData.primaryContactPhone &&
      formData.officialEmail &&
      documentUri &&
      (!needsAge || ownerAge)
    );
  };

  return (
    <RoleApplicationForm title="Organization application" description="Register your emergency service organization and provide its government verification document."
      onBack={submitting ? undefined : applicationExit.requestLeave} showRegistrationStep={!fromAccount}
      error={error} submit={{ label: 'Submit for verification', valid: Boolean(isFormValid()), busy: submitting, onPress: handleSubmit }}
      overlays={<>
        {dropdownVisible && (
          <RoleApplicationChoices title="Select organization type" options={organizationTypes} value={formData.organizationType}
            onSelect={selectOrganizationType} onClose={closeDropdown} />
        )}
        {applicationExit.confirming && <LeaveRoleApplication keep={applicationExit.keep}
          discard={applicationExit.discard} stay={applicationExit.stay} />}
      </>}>
      <RoleApplicationCard style={[styles.fields, styles.firstCard]}>
        <Field appearance="paper"
          label="Organization Name *"
          accessibilityLabel="Organization Name"
          placeholder="e.g. Kathmandu Emergency Response Center"
          value={formData.organizationName}
          onChangeText={(text) => handleInputChange('organizationName', text)}
        />
        <SelectBox
          label="Type / Role *"
          value={formData.organizationType}
          placeholder="Select organization type"
          onPress={showOrganizationTypeDropdown}
        />
        <Field appearance="paper"
          label="Zone / District / Municipality *"
          accessibilityLabel="Zone / District / Municipality"
          placeholder="e.g. Kathmandu District, Ward 10"
          value={formData.zoneDistrictMunicipality}
          onChangeText={(text) => handleInputChange('zoneDistrictMunicipality', text)}
        />
      </RoleApplicationCard>

      <View style={styles.sectionHeader}>
        <Contact size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>Contact Information</Text>
      </View>
      <RoleApplicationCard style={styles.fields}>
        <Field appearance="paper"
          label="Primary Contact Name *"
          accessibilityLabel="Primary Contact Name"
          placeholder="Authorized representative name"
          value={formData.primaryContactName}
          onChangeText={(text) => handleInputChange('primaryContactName', text)}
        />
        <Field appearance="paper"
          label="Primary Contact Phone *"
          accessibilityLabel="Primary Contact Phone"
          placeholder="98XXXXXXXX"
          keyboardType="phone-pad"
          left={<Text style={styles.countryCode}>🇳🇵 +977</Text>}
          value={formData.primaryContactPhone}
          onChangeText={(text) => handleInputChange('primaryContactPhone', text)}
        />
        <Field appearance="paper"
          label="Official Email *"
          accessibilityLabel="Official Email"
          placeholder="official@organization.gov.np"
          keyboardType="email-address"
          autoCapitalize="none"
          value={formData.officialEmail}
          onChangeText={(text) => handleInputChange('officialEmail', text)}
        />
      </RoleApplicationCard>

      <View style={styles.sectionHeader}>
        <Building2 size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>Organization Status</Text>
      </View>
      <RoleApplicationCard>
        <View style={styles.toggleRow}>
          <View style={styles.flex}>
            <Text style={styles.toggleLabel}>Public or Private Status</Text>
            <Text style={styles.caption}>
              {formData.publicPrivate ? 'Government-run/Public' : 'Private Organization'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Public or Private Status"
            value={formData.publicPrivate}
            onValueChange={(value) => handleInputChange('publicPrivate', value)}
            trackColor={{ false: colors.strong, true: colors.ok }}
            thumbColor={colors.text}
            ios_backgroundColor={colors.strong}
          />
        </View>
        <Text style={styles.toggleDescription}>
          {formData.publicPrivate
            ? 'Government agencies will be prioritized in emergency dispatch.'
            : 'Private organizations require additional verification.'}
        </Text>
      </RoleApplicationCard>

      <View style={styles.sectionHeader}>
        <Info size={18} color={colors.text2} strokeWidth={1.75} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Additional Details <Text style={styles.optional}>(Optional)</Text>
        </Text>
      </View>
      <RoleApplicationCard style={styles.fields}>
        <View style={styles.pair}>
          <View style={styles.flex}>
            <Field appearance="paper"
              label="Number of Staff"
              accessibilityLabel="Number of Staff"
              placeholder="e.g., 50"
              keyboardType="number-pad"
              value={formData.staffCount}
              onChangeText={(text) => handleInputChange('staffCount', text)}
            />
          </View>
          <View style={styles.flex}>
            <Field appearance="paper"
              label="Shift Hours"
              accessibilityLabel="Shift Hours"
              placeholder="e.g., 24/7"
              value={formData.shiftHours}
              onChangeText={(text) => handleInputChange('shiftHours', text)}
            />
          </View>
        </View>
        <Field appearance="paper"
          label="Specialization"
          accessibilityLabel="Specialization"
          placeholder="e.g., Trauma care, Fire response, Search & rescue"
          value={formData.specialization}
          onChangeText={(text) => handleInputChange('specialization', text)}
        />
        <Field appearance="paper"
          label="Emergency Vehicles / Equipment"
          accessibilityLabel="Emergency Vehicles / Equipment"
          placeholder="e.g., 3 ambulances, 2 fire trucks, rescue gear"
          value={formData.emergencyVehicles}
          onChangeText={(text) => handleInputChange('emergencyVehicles', text)}
        />
        <View>
          <Text style={styles.label}>Additional Details</Text>
          <TextInput
            accessibilityLabel="Additional Details"
            style={styles.notes}
            placeholder="Any other relevant information about your organization..."
            placeholderTextColor={colors.text3}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            value={formData.additionalDetails}
            onChangeText={(text) => handleInputChange('additionalDetails', text)}
          />
        </View>
      </RoleApplicationCard>

      <View style={styles.docBlock}>
        <Text style={styles.label}>Registration document (JPEG or PNG, up to 5 MB) *</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={documentUri ? 'Change photo' : 'Choose photo'}
          onPress={pickDocument}
          style={({ pressed }) => [styles.upload, pressed && styles.pressed]}
        >
          {documentUri ? (
            <Image source={{ uri: documentUri }} style={styles.thumb} />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}>
              <Upload size={20} color={colors.text2} strokeWidth={1.75} />
            </View>
          )}
          <View style={styles.flex}>
            <Text style={styles.uploadTitle}>{documentUri ? 'Change photo' : 'Choose photo'}</Text>
            <Text style={styles.caption}>
              {documentUri ? 'Tap to pick a different photo' : 'From your photo library'}
            </Text>
          </View>
          {documentUri ? <RoleStatusLabel label="Added" tone="ok" /> : null}
        </Pressable>
      </View>

      {needsAge && (
        <View style={styles.ageBlock}>
          <Field appearance="paper"
            label="Your age (for your account) *"
            accessibilityLabel="Your age (for your account)"
            placeholder="e.g. 35"
            keyboardType="number-pad"
            maxLength={3}
            value={ownerAge}
            onChangeText={setOwnerAge}
          />
        </View>
      )}

      <RoleApplicationCard style={styles.infoCard}>
        <ShieldCheck size={20} color={colors.text2} strokeWidth={1.75} />
        <View style={styles.flex}>
          <Text style={styles.infoTitle}>Verification Required</Text>
          <Text style={styles.caption}>
            Your organization details will be verified by our team. Ensure all information is accurate and
            official for emergency operations.
          </Text>
        </View>
      </RoleApplicationCard>
    </RoleApplicationForm>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  firstCard: { marginTop: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, marginBottom: 10 },
  sectionTitle: { ...typography.headline, color: colors.text },
  optional: { ...typography.body, color: colors.text3 },
  fields: { gap: 16 },
  pair: { flexDirection: 'row', gap: 12 },
  label: { ...typography.label, color: colors.text2, marginBottom: 8 },
  caption: { ...typography.caption, color: colors.text3 },
  pressed: { backgroundColor: colors.pressed },
  countryCode: { ...typography.body, color: colors.text2, marginRight: 8 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleLabel: { ...typography.label, color: colors.text },
  toggleDescription: { ...typography.caption, color: colors.text3, marginTop: 12 },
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
  docBlock: { marginTop: 28 },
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
  ageBlock: { marginTop: 16 },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 28 },
  infoTitle: { ...typography.label, color: colors.text, marginBottom: 4 },
});

export default OrganizationRegistrationScreen;
