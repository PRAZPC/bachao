import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Switch,
  Modal,
  FlatList,
  Image,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../config/colors';
import { submitOrganizationApplication } from '../../services/organizationApplication';
import { photoSizeError } from '../../services/photoLimits';
import RegistrationDraft from '../../services/registrationDraft';

const OrganizationRegistrationScreen = () => {
  const router = useRouter();
  const [formData, setFormData] = useState({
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
  });

  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [documentUri, setDocumentUri] = useState<string | null>(null);
  const [ownerAge, setOwnerAge] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const showOrganizationTypeDropdown = () => {
    setCurrentDropdown('organizationType');
    setDropdownVisible(true);
  };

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
    if (submitting || !documentUri) return;
    let age: number | undefined;
    if (needsAge) {
      age = Number(ownerAge);
      if (!Number.isInteger(age) || age < 1 || age > 120) {
        setError('Enter your age in whole years.');
        return;
      }
    }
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
      router.replace('/(auth)/(profile-forms)/contact-soon');
    } catch (e: any) {
      const detail = e?.data?.detail;
      setError(typeof detail === 'string' ? detail : e?.message || 'Could not send your application.');
    } finally {
      setSubmitting(false);
    }
  };

  const isFormValid = () => {
    return formData.organizationName &&
           formData.organizationType &&
           formData.zoneDistrictMunicipality &&
           formData.primaryContactName &&
           formData.primaryContactPhone &&
           formData.officialEmail &&
           documentUri &&
           (!needsAge || ownerAge);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLightAlt} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.progressIndicator}>
            <View style={styles.progressActive} />
            <View style={styles.progressActive} />
            <View style={styles.progressActive} />
          </View>
          
          <Text style={styles.title}>Organization Profile</Text>
          <Text style={styles.subtitle}>
            Register your emergency service organization for network verification.
            <Text style={styles.highlightText}> Government verification required</Text>.
          </Text>
        </View>

        {/* Scrollable Content */}
        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Organization Details */}
          <View style={styles.section}>
            
            {/* Organization Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Organization Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Kathmandu Emergency Response Center"
                placeholderTextColor={Colors.textTertiary}
                value={formData.organizationName}
                onChangeText={(text) => handleInputChange('organizationName', text)}
              />
            </View>

            {/* Organization Type */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Type / Role <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TouchableOpacity
                style={styles.dropdownContainer}
                onPress={showOrganizationTypeDropdown}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.dropdownText,
                  !formData.organizationType && styles.dropdownPlaceholder
                ]}>
                  {formData.organizationType || 'Select organization type'}
                </Text>
                <MaterialIcons
                  name="arrow-drop-down"
                  size={wp('5%')}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Zone/District/Municipality */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Zone / District / Municipality <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Kathmandu District, Ward 10"
                placeholderTextColor={Colors.textTertiary}
                value={formData.zoneDistrictMunicipality}
                onChangeText={(text) => handleInputChange('zoneDistrictMunicipality', text)}
              />
            </View>
          </View>

          {/* Contact Information */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="contacts"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Contact Information</Text>
            </View>

            <View style={styles.contactCard}>
              {/* Primary Contact Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Primary Contact Name <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Authorized representative name"
                  placeholderTextColor={Colors.textTertiary}
                  value={formData.primaryContactName}
                  onChangeText={(text) => handleInputChange('primaryContactName', text)}
                />
              </View>

              {/* Primary Contact Phone */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Primary Contact Phone <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.phoneInputContainer}>
                  <View style={styles.countryCode}>
                    <Text style={styles.countryCodeText}>🇳🇵 +977</Text>
                  </View>
                  <TextInput
                    style={[styles.input, styles.phoneInput]}
                    placeholder="98XXXXXXXX"
                    placeholderTextColor={Colors.textTertiary}
                    keyboardType="phone-pad"
                    value={formData.primaryContactPhone}
                    onChangeText={(text) => handleInputChange('primaryContactPhone', text)}
                  />
                </View>
              </View>

              {/* Official Email */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Official Email <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="official@organization.gov.np"
                  placeholderTextColor={Colors.textTertiary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={formData.officialEmail}
                  onChangeText={(text) => handleInputChange('officialEmail', text)}
                />
              </View>
            </View>
          </View>

          {/* Organization Status */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="business"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Organization Status</Text>
            </View>

            <View style={styles.statusCard}>
              <View style={styles.toggleContainer}>
                <View style={styles.toggleTextContainer}>
                  <Text style={styles.toggleLabel}>Public or Private Status</Text>
                  <Text style={styles.toggleSubtitle}>
                    {formData.publicPrivate ? 'Government-run/Public' : 'Private Organization'}
                  </Text>
                </View>
                <Switch
                  value={formData.publicPrivate}
                  onValueChange={(value) => handleInputChange('publicPrivate', value)}
                  trackColor={{ false: Colors.borderLight, true: Colors.accentRed }}
                  thumbColor={Colors.white}
                  ios_backgroundColor={Colors.borderLight}
                />
              </View>
              <Text style={styles.toggleDescription}>
                {formData.publicPrivate 
                  ? 'Government agencies will be prioritized in emergency dispatch.'
                  : 'Private organizations require additional verification.'}
              </Text>
            </View>
          </View>

          {/* Additional Details (Optional) */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="info"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>
                Additional Details{' '}
                <Text style={styles.optionalText}>(Optional)</Text>
              </Text>
            </View>

            {/* Staff Count and Shift Hours */}
            <View style={styles.additionalGrid}>
              {/* Staff Count */}
              <View style={styles.additionalInputGroup}>
                <Text style={styles.inputLabel}>Number of Staff</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g., 50"
                  placeholderTextColor={Colors.textTertiary}
                  keyboardType="number-pad"
                  value={formData.staffCount}
                  onChangeText={(text) => handleInputChange('staffCount', text)}
                />
              </View>

              {/* Shift Hours */}
              <View style={styles.additionalInputGroup}>
                <Text style={styles.inputLabel}>Shift Hours</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g., 24/7"
                  placeholderTextColor={Colors.textTertiary}
                  value={formData.shiftHours}
                  onChangeText={(text) => handleInputChange('shiftHours', text)}
                />
              </View>
            </View>

            {/* Specialization */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Specialization</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Trauma care, Fire response, Search & rescue"
                placeholderTextColor={Colors.textTertiary}
                value={formData.specialization}
                onChangeText={(text) => handleInputChange('specialization', text)}
              />
            </View>

            {/* Emergency Vehicles/Equipment */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Emergency Vehicles / Equipment</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., 3 ambulances, 2 fire trucks, rescue gear"
                placeholderTextColor={Colors.textTertiary}
                value={formData.emergencyVehicles}
                onChangeText={(text) => handleInputChange('emergencyVehicles', text)}
              />
            </View>

            {/* Additional Details */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Additional Details</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Any other relevant information about your organization..."
                placeholderTextColor={Colors.textTertiary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={formData.additionalDetails}
                onChangeText={(text) => handleInputChange('additionalDetails', text)}
              />
            </View>
          </View>

          {/* Registration document */}
          <View style={styles.section}>
            <Text style={styles.inputLabel}>
              Registration document (JPEG or PNG, up to 5 MB) <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TouchableOpacity style={styles.dropdownContainer} onPress={pickDocument} activeOpacity={0.7}>
              <Text style={styles.dropdownText}>{documentUri ? 'Change photo' : 'Choose photo'}</Text>
              <MaterialIcons name="cloud-upload" size={wp('5%')} color={Colors.textSecondary} />
            </TouchableOpacity>
            {!!documentUri && <Image source={{ uri: documentUri }} style={styles.documentPreviewImage} />}
            {needsAge && (
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Your age (for your account) <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 35"
                  placeholderTextColor={Colors.textTertiary}
                  keyboardType="number-pad"
                  maxLength={3}
                  value={ownerAge}
                  onChangeText={setOwnerAge}
                />
              </View>
            )}
          </View>

          {/* Info Box */}
          <View style={styles.infoBox}>
            <MaterialIcons
              name="verified-user"
              size={wp('5%')}
              color={Colors.textSecondary}
            />
            <View style={styles.infoContent}>
              <Text style={styles.infoTitle}>Verification Required</Text>
              <Text style={styles.infoText}>
                Your organization details will be verified by our team. 
                Ensure all information is accurate and official for emergency operations.
              </Text>
            </View>
          </View>

          {/* Spacer for bottom button */}
          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Sticky Bottom Action Area */}
        <View style={styles.bottomActionArea}>
          {!!error && <Text style={styles.applicationErrorText}>{error}</Text>}

          {/* Submit Button */}
          <TouchableOpacity
            style={[
              styles.submitButton,
              !isFormValid() && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!isFormValid() || submitting}
            activeOpacity={0.95}
          >
            <Text style={styles.submitButtonText}>{submitting ? 'Sending...' : 'Submit for Verification'}</Text>
            <MaterialIcons
              name="send"
              size={wp('5%')}
              color={Colors.white}
              style={styles.submitIcon}
            />
          </TouchableOpacity>

          {/* Home Indicator */}
          
        </View>
      </KeyboardAvoidingView>

      {/* Organization Type Dropdown Modal */}
      <Modal
        visible={dropdownVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setDropdownVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDropdownVisible(false)}
        >
          <View style={styles.dropdownModal}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownHeaderText}>Select Organization Type</Text>
              <TouchableOpacity onPress={() => setDropdownVisible(false)}>
                <MaterialIcons
                  name="close"
                  size={wp('5%')}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
            <FlatList
              data={organizationTypes}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => selectOrganizationType(item)}
                >
                  <Text style={styles.dropdownItemText}>{item}</Text>
                  {formData.organizationType === item && (
                    <MaterialIcons
                      name="check"
                      size={wp('4.5%')}
                      color={Colors.primary}
                    />
                  )}
                </TouchableOpacity>
              )}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  applicationErrorText: {
    color: Colors.accentRed,
    fontSize: 13,
    marginBottom: 8,
  },
  documentPreviewImage: {
    width: '100%',
    height: 160,
    marginTop: 12,
    borderRadius: 8,
    resizeMode: 'cover',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLightAlt,
  },
  statusBarSpacer: {
    height: hp('3%'),
    backgroundColor: Colors.backgroundLightAlt,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLightAlt,
  },
  progressIndicator: {
    flexDirection: 'row',
    gap: wp('1%'),
    marginBottom: hp('3%'),
  },
  progressActive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: Colors.primary,
    borderRadius: wp('0.5%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('8%'),
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
    lineHeight: hp('4.5%'),
  },
  subtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: Colors.textSecondary,
    lineHeight: hp('3%'),
  },
  highlightText: {
    color: Colors.accentRed,
    fontFamily: 'PublicSans_500Medium',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('25%'),
  },
  section: {
    marginBottom: hp('4%'),
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('2%'),
    gap: wp('2%'),
  },
  sectionTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  optionalText: {
    fontFamily: 'PublicSans_400Regular',
    textTransform: 'none',
    color: Colors.textTertiary,
  },
  contactCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('4%'),
  },
  statusCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('4%'),
  },
  inputGroup: {
    marginBottom: hp('2.5%'),
  },
  inputLabel: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
    paddingLeft: wp('1%'),
  },
  requiredStar: {
    color: Colors.accentRed,
  },
  input: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.8%'),
  },
  textArea: {
    height: hp('12%'),
    textAlignVertical: 'top',
    paddingTop: hp('1.8%'),
  },
  dropdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.8%'),
  },
  dropdownText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    flex: 1,
  },
  dropdownPlaceholder: {
    color: Colors.textTertiary,
  },
  phoneInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  countryCode: {
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.8%'),
    borderRightWidth: 1,
    borderRightColor: Colors.borderLight,
  },
  countryCodeText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
  },
  phoneInput: {
    flex: 1,
    borderWidth: 0,
    marginLeft: 0,
    paddingLeft: wp('4%'),
  },
  toggleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp('1.5%'),
  },
  toggleTextContainer: {
    flex: 1,
  },
  toggleLabel: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  toggleSubtitle: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
  },
  toggleDescription: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
  },
  additionalGrid: {
    flexDirection: 'row',
    gap: wp('3%'),
    marginBottom: hp('2.5%'),
  },
  additionalInputGroup: {
    flex: 1,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    marginBottom: hp('3%'),
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('0.5%'),
  },
  infoText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.accentRed,
    lineHeight: hp('2.5%'),
  },
  bottomSpacer: {
    height: hp('2%'),
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLightAlt,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  submitButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: Colors.primary,
    borderRadius: wp('3.5%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  submitButtonDisabled: {
    backgroundColor: Colors.textTertiary,
    opacity: 0.7,
  },
  submitButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
  },
  submitIcon: {
    marginLeft: wp('2%'),
  },
  homeIndicator: {
    width: wp('32%'),
    height: hp('0.4%'),
    backgroundColor: Colors.borderLight,
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('2%'),
  },
  // Dropdown Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropdownModal: {
    width: wp('85%'),
    maxHeight: hp('60%'),
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    overflow: 'hidden',
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: wp('5%'),
    paddingVertical: hp('2%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  dropdownHeaderText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: wp('5%'),
    paddingVertical: hp('2%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  dropdownItemText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    flex: 1,
  },
});

export default OrganizationRegistrationScreen;