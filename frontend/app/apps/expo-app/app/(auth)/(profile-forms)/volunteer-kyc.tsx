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
  Image,
  TextInput,
  Modal,
  FlatList,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../config/colors';
import { submitVolunteerApplication } from '../../services/volunteerApplication';
import { photoSizeError } from '../../services/photoLimits';
import RegistrationDraft from '../../services/registrationDraft';

const VolunteerKYCScreen = () => {
  const router = useRouter();
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    licenseNumber: '',
    specialization: '',
    yearsOfExperience: '',
    organization: '',
  });

  const [documents, setDocuments] = useState({
    medicalId: null as string | null,
    policeId: null as string | null,
    certifications: null as string | null,
    profilePhoto: null as string | null,
    additionalCert1: null as string | null,
    additionalCert2: null as string | null,
  });

  const [ownerAge, setOwnerAge] = useState('');
  const [submitting, setSubmitting] = useState(false);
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

  const experienceYears = [
    'Less than 1 year',
    '1-2 years',
    '3-5 years',
    '5-10 years',
    '10+ years',
  ];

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
        setDocuments(prev => ({
          ...prev,
          [type]: result.assets[0].uri,
        }));
      }
    } catch (error) {
      alert('Failed to pick image');
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const showDropdown = (type: 'specialization' | 'yearsOfExperience') => {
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
    if (submitting || !isFormValid()) return;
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
      router.replace('/(auth)/(profile-forms)/v-application-submitted');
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
      formData.phoneNumber &&
      formData.licenseNumber &&
      formData.specialization &&
      documents.profilePhoto &&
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

          <Text style={styles.title}>Volunteer Verification</Text>
          <Text style={styles.subtitle}>
            Complete your KYC to join the verified responder network
          </Text>
        </View>

        {/* Scrollable Content */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Personal Details */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="person"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Personal Details</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Full Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Dr. Aarav Sharma"
                placeholderTextColor={Colors.textTertiary}
                value={formData.fullName}
                onChangeText={(text) => handleInputChange('fullName', text)}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Email Address <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="name@example.com"
                placeholderTextColor={Colors.textTertiary}
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.email}
                onChangeText={(text) => handleInputChange('email', text)}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Phone Number <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="+977 98XXXXXXX"
                placeholderTextColor={Colors.textTertiary}
                keyboardType="phone-pad"
                value={formData.phoneNumber}
                onChangeText={(text) => handleInputChange('phoneNumber', text)}
              />
            </View>
          </View>

          {needsAge && (
            <View style={styles.section}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Age <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Your age in years"
                  placeholderTextColor={Colors.textTertiary}
                  keyboardType="number-pad"
                  value={ownerAge}
                  onChangeText={setOwnerAge}
                />
              </View>
            </View>
          )}

          {/* Professional Details */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="work"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Professional Details</Text>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                License/Certification Number <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. MBBS-12345, NMC-67890"
                placeholderTextColor={Colors.textTertiary}
                value={formData.licenseNumber}
                onChangeText={(text) => handleInputChange('licenseNumber', text)}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Specialization <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TouchableOpacity
                style={styles.dropdownContainer}
                onPress={() => showDropdown('specialization')}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.dropdownText,
                  !formData.specialization && styles.dropdownPlaceholder
                ]}>
                  {formData.specialization || 'Select Specialization'}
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
                Years of Experience
              </Text>
              <TouchableOpacity
                style={styles.dropdownContainer}
                onPress={() => showDropdown('yearsOfExperience')}
                activeOpacity={0.7}
              >
                <Text style={[
                  styles.dropdownText,
                  !formData.yearsOfExperience && styles.dropdownPlaceholder
                ]}>
                  {formData.yearsOfExperience || 'Select Experience'}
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
                Organization/Affiliation
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Teaching Hospital, Red Cross Nepal"
                placeholderTextColor={Colors.textTertiary}
                value={formData.organization}
                onChangeText={(text) => handleInputChange('organization', text)}
              />
            </View>
          </View>

          {/* Required Documents */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="folder"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Required Documents</Text>
            </View>

            <Text style={styles.sectionNote}>
              Upload clear images of your official documents. All documents will be verified.
            </Text>

            {/* Profile Photo */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.medical.light }]}>
                  <MaterialIcons
                    name="face"
                    size={wp('5%')}
                    color={Colors.medical.icon}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Profile Photo <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Clear front-facing photo for identification
                  </Text>
                </View>
                {documents.profilePhoto && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('profilePhoto')}
                activeOpacity={0.7}
              >
                {documents.profilePhoto ? (
                  <Image
                    source={{ uri: documents.profilePhoto }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="add-a-photo"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload photo
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Medical ID */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.medical.light }]}>
                  <MaterialIcons
                    name="medical-services"
                    size={wp('5%')}
                    color={Colors.medical.icon}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Medical ID/License <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Doctor, Nurse, Paramedic license
                  </Text>
                </View>
                {documents.medicalId && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('medicalId')}
                activeOpacity={0.7}
              >
                {documents.medicalId ? (
                  <Image
                    source={{ uri: documents.medicalId }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="description"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload document
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Police ID */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.police.light }]}>
                  <MaterialIcons
                    name="local-police"
                    size={wp('5%')}
                    color={Colors.police.icon}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Police ID / Badge
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Official identification (if applicable)
                  </Text>
                </View>
                {documents.policeId && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('policeId')}
                activeOpacity={0.7}
              >
                {documents.policeId ? (
                  <Image
                    source={{ uri: documents.policeId }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="badge"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload document
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Certifications */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.fire.light }]}>
                  <MaterialIcons
                    name="verified"
                    size={wp('5%')}
                    color={Colors.fire.icon}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Other Certifications
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Firefighter, First Responder, Disaster Management
                  </Text>
                </View>
                {documents.certifications && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('certifications')}
                activeOpacity={0.7}
              >
                {documents.certifications ? (
                  <Image
                    source={{ uri: documents.certifications }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="school"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload certificates
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Additional Certifications (Optional) */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="add"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>
                Additional Certifications{' '}
                <Text style={styles.optionalText}>(Optional)</Text>
              </Text>
            </View>

            {/* Additional Cert 1 */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.surfaceLight }]}>
                  <MaterialIcons
                    name="description"
                    size={wp('5%')}
                    color={Colors.textSecondary}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Additional Certificate 1
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Any other relevant certification
                  </Text>
                </View>
                {documents.additionalCert1 && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('additionalCert1')}
                activeOpacity={0.7}
              >
                {documents.additionalCert1 ? (
                  <Image
                    source={{ uri: documents.additionalCert1 }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="cloud-upload"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload certificate
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Additional Cert 2 */}
            <View style={styles.documentCard}>
              <View style={styles.documentHeader}>
                <View style={[styles.iconContainer, { backgroundColor: Colors.surfaceLight }]}>
                  <MaterialIcons
                    name="description"
                    size={wp('5%')}
                    color={Colors.textSecondary}
                  />
                </View>
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>
                    Additional Certificate 2
                  </Text>
                  <Text style={styles.documentSubtitle}>
                    Any other relevant certification
                  </Text>
                </View>
                {documents.additionalCert2 && (
                  <View style={styles.checkmark}>
                    <MaterialIcons
                      name="check"
                      size={wp('4%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.uploadButton}
                onPress={() => pickDocument('additionalCert2')}
                activeOpacity={0.7}
              >
                {documents.additionalCert2 ? (
                  <Image
                    source={{ uri: documents.additionalCert2 }}
                    style={styles.previewImage}
                  />
                ) : (
                  <>
                    <MaterialIcons
                      name="cloud-upload"
                      size={wp('12%')}
                      color={Colors.textTertiary}
                    />
                    <Text style={styles.uploadText}>
                      Tap to upload certificate
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Verification Note */}
          <View style={styles.verificationNote}>
            <MaterialIcons
              name="verified-user"
              size={wp('5%')}
              color={Colors.accentRed}
            />
            <Text style={styles.verificationText}>
              Your documents will be verified within <Text style={styles.boldText}>24-48 hours</Text>.
              You will receive a notification once verification is complete.
            </Text>
          </View>

          {/* Spacer for bottom button */}
          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Sticky Bottom Action Area */}
        <View style={styles.bottomActionArea}>
          {!!error && <Text style={{ color: Colors.accentRed, marginBottom: 8 }}>{error}</Text>}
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
            <Text style={styles.submitButtonText}>{submitting ? 'Sending...' : 'Submit for Verification'}</Text>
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
    backgroundColor: Colors.textTertiary,
    borderRadius: wp('0.5%'),
    opacity: 0.4,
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
    paddingBottom: hp('30%'),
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
  sectionNote: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    marginBottom: hp('2%'),
    lineHeight: hp('2.5%'),
    paddingLeft: wp('1%'),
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
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.8%'),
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
  documentCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('4%'),
    marginBottom: hp('2%'),
  },
  documentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('2%'),
    gap: wp('3%'),
  },
  iconContainer: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('3%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  documentInfo: {
    flex: 1,
  },
  documentTitle: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4.2%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  documentSubtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
  },
  checkmark: {
    width: wp('6%'),
    height: wp('6%'),
    borderRadius: wp('3%'),
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadButton: {
    height: hp('18%'),
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 2,
    borderColor: Colors.borderLight,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: wp('2.5%'),
  },
  uploadText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.5%'),
    color: Colors.textTertiary,
    marginTop: hp('1%'),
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
    marginTop: hp('2%'),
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

export default VolunteerKYCScreen;