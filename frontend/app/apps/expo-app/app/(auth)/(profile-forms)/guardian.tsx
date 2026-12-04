import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  TextInput,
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
import { submitGuardianApplication } from '../../services/guardianApplication';
import { photoSizeError } from '../../services/photoLimits';

const GuardianApplicationScreen = () => {
  const router = useRouter();
const [formData, setFormData] = useState({
  fullName: '',
  age: '',
  email: '',
  serviceType: '',
  organization: '', 
  zoneRegion: '',
  shiftPreference: '',
  specialization: '',
});
  const [certificateUri, setCertificateUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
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
const [currentDropdown, setCurrentDropdown] = useState<'serviceType' | 'organization' | 'shiftPreference' | null>(null);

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

  const shiftPreferences = [
    'Day Shift',
    'Night Shift',
    '24/7 On-Call',
    'Flexible / Volunteer',
  ];

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

const showDropdown = (type: 'serviceType' | 'organization' | 'shiftPreference') => {
  setCurrentDropdown(type);
  setDropdownVisible(true);
};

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
    if (submitting || !certificateUri) return;
    const age = Number(formData.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) {
      setError('Enter your age in whole years.');
      return;
    }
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
      router.replace('/(auth)/(profile-forms)/application-submitted');
    } catch (e: any) {
      const detail = e?.data?.detail;
      setError(typeof detail === 'string' ? detail : e?.message || 'Could not send your application.');
    } finally {
      setSubmitting(false);
    }
  };

  const isFormValid = () => {
    return formData.fullName && 
           formData.email && 
           formData.serviceType && 
           formData.organization && 
           formData.zoneRegion &&
           formData.age &&
           certificateUri;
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
          
          <Text style={styles.title}>Guardian Application</Text>
          <Text style={styles.subtitle}>
            Join the verified responder network. Please provide your official credentials for validation.
          </Text>
        </View>

        {/* Scrollable Content */}
        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Personal Information */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="person"
                size={wp('5%')}
                color={Colors.accentRed}
              />
              <Text style={styles.sectionTitle}>Personal Information</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Full Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Aarav Sharma"
                placeholderTextColor={Colors.textTertiary}
                value={formData.fullName}
                onChangeText={(text) => handleInputChange('fullName', text)}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Age <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 28"
                placeholderTextColor={Colors.textTertiary}
                keyboardType="number-pad"
                maxLength={3}
                value={formData.age}
                onChangeText={(text) => handleInputChange('age', text)}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Email address <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. aarav@example.com"
                placeholderTextColor={Colors.textTertiary}
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.email}
                onChangeText={(text) => handleInputChange('email', text)}
              />
            </View>
          </View>

          {/* Service Details */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="local-police"
                size={wp('5%')}
                color={Colors.accentRed}
              />
              <Text style={styles.sectionTitle}>Service Details</Text>
            </View>

            {/* Emergency Service Type */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Emergency Service Type <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TouchableOpacity
                style={styles.dropdownContainer}
                onPress={() => showDropdown('serviceType')}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.dropdownText,
                  !formData.serviceType && styles.dropdownPlaceholder
                ]}>
                  {formData.serviceType || 'Select Role...'}
                </Text>
                <MaterialIcons
                  name="arrow-drop-down"
                  size={wp('5%')}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

<View style={styles.inputGroup}>
  <Text style={styles.inputLabel}>
    Organization <Text style={styles.requiredStar}>*</Text>
  </Text>
  <TouchableOpacity
    style={styles.dropdownContainer}
    onPress={() => showDropdown('organization')}
    activeOpacity={0.7}
  >
    <Text style={[
      styles.dropdownText,
      !formData.organization && styles.dropdownPlaceholder
    ]}>
      {formData.organization || 'Select your organization...'}
    </Text>
    <MaterialIcons
      name="arrow-drop-down"
      size={wp('5%')}
      color={Colors.textSecondary}
    />
  </TouchableOpacity>
</View>

            {/* Zone / Region */}
            <View style={styles.inputGroup}>
              <View style={styles.labelWithHelp}>
                <Text style={styles.inputLabel}>
                  Zone / Region <Text style={styles.requiredStar}>*</Text>
                </Text>
                <View style={styles.helpContainer}>
                  <MaterialIcons
                    name="help"
                    size={wp('4%')}
                    color={Colors.textTertiary}
                  />
                </View>
              </View>
              <TextInput
                style={styles.input}
                placeholder="e.g. Bagmati Province, Ward 4"
                placeholderTextColor={Colors.textTertiary}
                value={formData.zoneRegion}
                onChangeText={(text) => handleInputChange('zoneRegion', text)}
              />
            </View>
          </View>

          {/* Certificate */}
          <View style={styles.section}>
            <Text style={styles.inputLabel}>
              Certificate photo (JPEG or PNG, up to 5 MB) <Text style={styles.requiredStar}>*</Text>
            </Text>
            <TouchableOpacity style={styles.dropdownContainer} onPress={pickCertificate} activeOpacity={0.7}>
              <Text style={styles.dropdownText}>{certificateUri ? 'Change photo' : 'Choose photo'}</Text>
              <MaterialIcons name="cloud-upload" size={wp('5%')} color={Colors.textSecondary} />
            </TouchableOpacity>
            {certificateUri && <Image source={{ uri: certificateUri }} style={styles.certificatePreview} />}
          </View>

          {/* Logistics (Optional) */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="calendar-month"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>
                Logistics{' '}
                <Text style={styles.optionalText}>(Optional)</Text>
              </Text>
            </View>

            {/* Shift Preference */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Shift Preference</Text>
              <TouchableOpacity
                style={styles.dropdownContainer}
                onPress={() => showDropdown('shiftPreference')}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.dropdownText,
                  !formData.shiftPreference && styles.dropdownPlaceholder
                ]}>
                  {formData.shiftPreference || 'Select Preference'}
                </Text>
                <MaterialIcons
                  name="arrow-drop-down"
                  size={wp('5%')}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Specialization */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Specialization</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="e.g. K9 Unit, Trauma Surgery, Water Rescue..."
                placeholderTextColor={Colors.textTertiary}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                value={formData.specialization}
                onChangeText={(text) => handleInputChange('specialization', text)}
              />
            </View>

          </View>

          {/* Spacer for bottom button */}
          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Sticky Bottom Action Area */}
        <View style={styles.bottomActionArea}>
          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {/* Submit Application Button */}
          <TouchableOpacity
            style={[
              styles.submitButton,
              !isFormValid() && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!isFormValid() || submitting}
            activeOpacity={0.95}
          >
            <Text style={styles.submitButtonText}>{submitting ? 'Sending...' : 'Submit Application'}</Text>
            <MaterialIcons
              name="arrow-forward"
              size={wp('5%')}
              color={Colors.white}
              style={styles.submitIcon}
            />
          </TouchableOpacity>

          {/* Home Indicator */}
          
        </View>
      </KeyboardAvoidingView>

      {/* Dropdown Modal */}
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
              <Text style={styles.dropdownHeaderText}>{getDropdownTitle()}</Text>
              <TouchableOpacity onPress={() => setDropdownVisible(false)}>
                <MaterialIcons
                  name="close"
                  size={wp('5%')}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
            <FlatList
              data={getDropdownOptions()}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => selectOption(item)}
                >
                  <Text style={styles.dropdownItemText}>{item}</Text>
                  {formData[currentDropdown!] === item && (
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
  progressInactive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: Colors.accentRed,
    opacity: 0.4,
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
  labelWithHelp: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  helpContainer: {
    padding: wp('1%'),
  },
  input: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.8%'),
  },
  textArea: {
    height: hp('10%'),
    textAlignVertical: 'top',
    paddingTop: hp('1.8%'),
  },
  dropdownContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceLight,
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
  },
  dropdownPlaceholder: {
    color: Colors.textTertiary,
  },
  verificationNote: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    marginTop: hp('1%'),
  },
  verificationText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.2%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
    flex: 1,
  },
  boldText: {
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  certificatePreview: {
    width: '100%',
    height: hp('20%'),
    borderRadius: wp('3%'),
    marginTop: hp('1%'),
  },
  errorText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.5%'),
    color: Colors.accentRed,
    marginBottom: hp('1%'),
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
    width: wp('80%'),
    maxHeight: hp('50%'),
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
  },
});

export default GuardianApplicationScreen;