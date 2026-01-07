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
  TextInput
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../config/colors';
import { UserService } from '../../services/api';

const CivilianProfileScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ session_id: string }>();

  // Ensure session_id is a string, not an array
  const session_id = Array.isArray(params.session_id)
    ? params.session_id[0]
    : params.session_id;

  console.log('=== Civilian Profile Screen ===');
  console.log('Raw params:', params);
  console.log('Extracted session_id:', session_id);
  console.log('session_id type:', typeof session_id);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    bloodGroup: '',
    ageRange: '',
    medicalNotes: '',
  });

  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [currentDropdown, setCurrentDropdown] = useState<'bloodGroup' | 'ageRange' | null>(null);

  const bloodGroups = [
    'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'
  ];

  const ageRanges = [
    'Under 18',
    '18 - 24',
    '25 - 34',
    '35 - 44',
    '45 - 64',
    '65+'
  ];

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const showDropdown = (type: 'bloodGroup' | 'ageRange') => {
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
    if (currentDropdown === 'bloodGroup') return bloodGroups;
    if (currentDropdown === 'ageRange') return ageRanges;
    return [];
  };

  const getDropdownTitle = () => {
    if (currentDropdown === 'bloodGroup') return 'Select Blood Group';
    if (currentDropdown === 'ageRange') return 'Select Age Range';
    return 'Select';
  };

  const handleSubmit = async () => {
    console.log('=== handleSubmit called ===');
    console.log('session_id:', session_id);
    console.log('session_id type:', typeof session_id);

    if (!session_id) {
      alert('Session ID missing. Please restart registration.');
      return;
    }

    if (!isFormValid()) {
      alert('Please fill in all required fields');
      return;
    }

    // Parse age from age range selection
    let age = 25; // Default fallback
    if (formData.ageRange) {
      const ageMatch = formData.ageRange.match(/\d+/);
      if (ageMatch) {
        age = parseInt(ageMatch[0]);
      }
    }

    const requestData = {
      session_id: String(session_id), // Ensure it's a string
      name: formData.fullName,
      age: age,
      email: formData.email,
      nid: '', // Optional
    };

    console.log('Request data:', requestData);

    try {
      console.log('Calling UserService.registerStep2...');
      const result = await UserService.registerStep2(requestData);
      console.log('API response:', result);

      // Navigate to document upload
      router.push({
        pathname: '/(auth)/document-upload',
        params: { session_id: String(session_id) }
      });
    } catch (error: any) {
      console.error('Profile save failed:', error);
      console.error('Error details:', {
        message: error.message,
        data: error.data,
        statusCode: error.statusCode
      });
      const errorMsg = error?.data?.detail || error?.message || 'Failed to save profile';
      alert(errorMsg);
    }
  };

  const isFormValid = () => {
    return formData.fullName &&
      formData.email &&
      formData.emergencyContactName &&
      formData.emergencyContactPhone;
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

          <Text style={styles.title}>Civilian Profile</Text>
          <Text style={styles.subtitle}>
            These details help responders assist you faster. You can{' '}
            <Text style={styles.highlightText}>edit this later</Text>
            {' '}in settings.
          </Text>
        </View>

        {/* Scrollable Content */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Verified Phone */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Verified Phone</Text>
            <View style={styles.verifiedPhoneContainer}>
              <MaterialIcons
                name="smartphone"
                size={wp('5%')}
                color={Colors.textSecondary}
                style={styles.phoneIcon}
              />
              <Text style={styles.verifiedPhoneText}>+977 9841 ••••••</Text>
              <MaterialIcons
                name="verified"
                size={wp('5%')}
                color={Colors.success}
                style={styles.verifiedIcon}
              />
            </View>
          </View>

          {/* Personal Details */}
          <View style={styles.section}>

            {/* Full Name */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>
                Full Name <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Aarav Mishra"
                placeholderTextColor={Colors.textTertiary}
                value={formData.fullName}
                onChangeText={(text) => handleInputChange('fullName', text)}
              />
            </View>

            {/* Email Address */}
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
          </View>

          {/* Emergency Contact */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="home"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>Emergency Contact</Text>
            </View>

            <View style={styles.emergencyContactCard}>
              {/* Contact Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Contact Name <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Family member or friend"
                  placeholderTextColor={Colors.textTertiary}
                  value={formData.emergencyContactName}
                  onChangeText={(text) => handleInputChange('emergencyContactName', text)}
                />
              </View>

              {/* Phone Number */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Phone Number <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="+977"
                  placeholderTextColor={Colors.textTertiary}
                  keyboardType="phone-pad"
                  value={formData.emergencyContactPhone}
                  onChangeText={(text) => handleInputChange('emergencyContactPhone', text)}
                />
              </View>
            </View>
          </View>

          {/* Medical Details (Optional) */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <MaterialIcons
                name="medical-information"
                size={wp('5%')}
                color={Colors.textSecondary}
              />
              <Text style={styles.sectionTitle}>
                Medical Details{' '}
                <Text style={styles.optionalText}>(Optional)</Text>
              </Text>
            </View>

            {/* Blood Group and Age Range */}
            <View style={styles.medicalGrid}>
              {/* Blood Group */}
              <View style={styles.medicalInputGroup}>
                <Text style={styles.inputLabel}>Blood Group</Text>
                <TouchableOpacity
                  style={styles.dropdownContainer}
                  onPress={() => showDropdown('bloodGroup')}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.dropdownText,
                    !formData.bloodGroup && styles.dropdownPlaceholder
                  ]}>
                    {formData.bloodGroup || 'Select'}
                  </Text>
                  <MaterialIcons
                    name="arrow-drop-down"
                    size={wp('5%')}
                    color={Colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              {/* Age Range */}
              <View style={styles.medicalInputGroup}>
                <Text style={styles.inputLabel}>Age Range</Text>
                <TouchableOpacity
                  style={styles.dropdownContainer}
                  onPress={() => showDropdown('ageRange')}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.dropdownText,
                    !formData.ageRange && styles.dropdownPlaceholder
                  ]}>
                    {formData.ageRange || 'Select'}
                  </Text>
                  <MaterialIcons
                    name="arrow-drop-down"
                    size={wp('5%')}
                    color={Colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Medical Notes */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Medical Notes</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Briefly list any allergies or chronic conditions..."
                placeholderTextColor={Colors.textTertiary}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={formData.medicalNotes}
                onChangeText={(text) => handleInputChange('medicalNotes', text)}
              />
            </View>
          </View>

          {/* Spacer for bottom button */}
          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Sticky Bottom Action Area */}
        <View style={styles.bottomActionArea}>
          {/* Save Profile Button */}
          <TouchableOpacity
            style={[
              styles.saveButton,
              !isFormValid() && styles.saveButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!isFormValid()}
            activeOpacity={0.95}
          >
            <Text style={styles.saveButtonText}>Save Profile</Text>
            <MaterialIcons
              name="check"
              size={wp('5%')}
              color={Colors.white}
              style={styles.saveIcon}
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
    color: Colors.textPrimary,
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
  sectionLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('1.5%'),
    paddingLeft: wp('1%'),
  },
  verifiedPhoneContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    paddingHorizontal: wp('4%'),
    height: hp('6.5%'),
  },
  phoneIcon: {
    marginRight: wp('3%'),
  },
  verifiedPhoneText: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textSecondary,
  },
  verifiedIcon: {
    marginLeft: wp('2%'),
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
  emergencyContactCard: {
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
  medicalGrid: {
    flexDirection: 'row',
    gap: wp('3%'),
    marginBottom: hp('2.5%'),
  },
  medicalInputGroup: {
    flex: 1,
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
  saveButton: {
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
  saveButtonDisabled: {
    backgroundColor: Colors.textTertiary,
    opacity: 0.7,
  },
  saveButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
  },
  saveIcon: {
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

export default CivilianProfileScreen;