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
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppBar } from '../../../components/ui';
import * as ImagePicker from 'expo-image-picker';
import { Building2, Check, ChevronDown, Contact, Info, Send, ShieldCheck, Upload, X } from 'lucide-react-native';
import { Button, Card, Field, IconButton, ProgressBars, StatusChip } from '../../../components/ui';
import { colors, fonts, radius, typography } from '../../config/theme';
import { submitOrganizationApplication } from '../../services/organizationApplication';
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

const OrganizationRegistrationScreen = () => {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();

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
  }, from === 'profile');

  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [documentUri, setDocumentUri] = useRegistrationField<string | null>('organization.documentUri', null, from === 'profile');
  const [ownerAge, setOwnerAge] = useRegistrationField('organization.ownerAge', '', from === 'profile');
  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const applicationExit = useRoleApplicationExit(from, 'organization', submitting);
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
      if (from === 'profile') {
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
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Organization application" onBack={submitting ? undefined : applicationExit.requestLeave} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <ProgressBars step={3} />

            <Text style={styles.title}>Organization Profile</Text>
            <Text style={styles.subtitle}>
              Register your emergency service organization for network verification.
              <Text style={styles.highlight}> Government verification required</Text>.
            </Text>

            <Card style={[styles.fields, styles.firstCard]}>
              <Field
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
              <Field
                label="Zone / District / Municipality *"
                accessibilityLabel="Zone / District / Municipality"
                placeholder="e.g. Kathmandu District, Ward 10"
                value={formData.zoneDistrictMunicipality}
                onChangeText={(text) => handleInputChange('zoneDistrictMunicipality', text)}
              />
            </Card>

            <View style={styles.sectionHeader}>
              <Contact size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Contact Information</Text>
            </View>
            <Card style={styles.fields}>
              <Field
                label="Primary Contact Name *"
                accessibilityLabel="Primary Contact Name"
                placeholder="Authorized representative name"
                value={formData.primaryContactName}
                onChangeText={(text) => handleInputChange('primaryContactName', text)}
              />
              <Field
                label="Primary Contact Phone *"
                accessibilityLabel="Primary Contact Phone"
                placeholder="98XXXXXXXX"
                keyboardType="phone-pad"
                left={<Text style={styles.countryCode}>🇳🇵 +977</Text>}
                value={formData.primaryContactPhone}
                onChangeText={(text) => handleInputChange('primaryContactPhone', text)}
              />
              <Field
                label="Official Email *"
                accessibilityLabel="Official Email"
                placeholder="official@organization.gov.np"
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.officialEmail}
                onChangeText={(text) => handleInputChange('officialEmail', text)}
              />
            </Card>

            <View style={styles.sectionHeader}>
              <Building2 size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Organization Status</Text>
            </View>
            <Card>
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
            </Card>

            <View style={styles.sectionHeader}>
              <Info size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>
                Additional Details <Text style={styles.optional}>(Optional)</Text>
              </Text>
            </View>
            <Card style={styles.fields}>
              <View style={styles.pair}>
                <View style={styles.flex}>
                  <Field
                    label="Number of Staff"
                    accessibilityLabel="Number of Staff"
                    placeholder="e.g., 50"
                    keyboardType="number-pad"
                    value={formData.staffCount}
                    onChangeText={(text) => handleInputChange('staffCount', text)}
                  />
                </View>
                <View style={styles.flex}>
                  <Field
                    label="Shift Hours"
                    accessibilityLabel="Shift Hours"
                    placeholder="e.g., 24/7"
                    value={formData.shiftHours}
                    onChangeText={(text) => handleInputChange('shiftHours', text)}
                  />
                </View>
              </View>
              <Field
                label="Specialization"
                accessibilityLabel="Specialization"
                placeholder="e.g., Trauma care, Fire response, Search & rescue"
                value={formData.specialization}
                onChangeText={(text) => handleInputChange('specialization', text)}
              />
              <Field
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
            </Card>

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
                {documentUri ? <StatusChip label="Added" tone="ok" icon={Check} /> : null}
              </Pressable>
            </View>

            {needsAge && (
              <View style={styles.ageBlock}>
                <Field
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

            <Card style={styles.infoCard}>
              <ShieldCheck size={20} color={colors.text2} strokeWidth={1.75} />
              <View style={styles.flex}>
                <Text style={styles.infoTitle}>Verification Required</Text>
                <Text style={styles.caption}>
                  Your organization details will be verified by our team. Ensure all information is accurate and
                  official for emergency operations.
                </Text>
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
            label={submitting ? 'Sending...' : 'Submit for Verification'}
            icon={Send}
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
              <Text style={styles.sheetTitle}>Select Organization Type</Text>
              <IconButton icon={X} onPress={closeDropdown} accessibilityLabel="Close" size={36} />
            </View>
            <FlatList
              data={organizationTypes}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const selected = currentDropdown ? formData.organizationType === item : formData.organizationType === item;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => selectOrganizationType(item)}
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
  highlight: { color: colors.text, fontFamily: fonts.medium },
  firstCard: { marginTop: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28, marginBottom: 12 },
  sectionTitle: { ...typography.headline, color: colors.text },
  optional: { ...typography.body, color: colors.text3 },
  fields: { gap: 16 },
  pair: { flexDirection: 'row', gap: 12 },
  label: { ...typography.label, color: colors.text2, marginBottom: 8 },
  caption: { ...typography.caption, color: colors.text3 },
  pressed: { backgroundColor: colors.pressed },
  countryCode: { ...typography.body, color: colors.text2, marginRight: 8 },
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
    fontFamily: fonts.regular,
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

export default OrganizationRegistrationScreen;
