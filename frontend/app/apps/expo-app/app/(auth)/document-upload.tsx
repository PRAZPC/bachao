import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { UserService } from '../services/api';

const DocumentUploadScreen = () => {
  const router = useRouter();
  const { session_id } = useLocalSearchParams<{ session_id: string }>();

  const [documents, setDocuments] = useState({
    citizenship: null as string | null,
    photo: null as string | null,
    license: null as string | null,
  });
  const [loading, setLoading] = useState(false);

  const pickDocument = async (type: 'citizenship' | 'photo' | 'license') => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled) {
        setDocuments(prev => ({
          ...prev,
          [type]: result.assets[0].uri,
        }));
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleContinue = async () => {
    if (!session_id) {
      Alert.alert('Error', 'Session ID missing. Please restart registration.');
      return;
    }

    if (!documents.citizenship || !documents.photo) {
      Alert.alert('Required', 'Please upload your photo and citizenship documents');
      return;
    }

    setLoading(true);
    try {
      // Upload documents
      await UserService.registerStep3(
        session_id,
        {
          uri: documents.photo,
          name: `user_photo_${Date.now()}.jpg`,
          type: 'image/jpeg',
        },
        {
          uri: documents.citizenship,
          name: `citizenship_front_${Date.now()}.jpg`,
          type: 'image/jpeg',
        },
        {
          uri: documents.citizenship, // Using same for back (you can add separate field)
          name: `citizenship_back_${Date.now()}.jpg`,
          type: 'image/jpeg',
        }
      );

      // Success - navigate to home
      Alert.alert('Success', 'Registration completed!', [
        {
          text: 'OK',
          onPress: () => router.replace('/(online)/home'),
        },
      ]);
    } catch (error: any) {
      console.error('Upload failed:', error);
      Alert.alert('Error', error.message || 'Failed to upload documents');
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    // Skip document upload and go to home
    Alert.alert(
      'Skip Document Upload',
      'You can upload documents later from your profile settings.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Skip',
          onPress: () => router.replace('/(online)/home'),
        },
      ]
    );
  };

  const isContinueDisabled = !documents.citizenship || !documents.photo || loading;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.progressIndicator}>
          <View style={styles.progressActive} />
          <View style={styles.progressInactive} />
          <View style={styles.progressInactive} />
        </View>

        <Text style={styles.title}>Submit documents</Text>
        <Text style={styles.subtitle}>
          Upload required documents for verification
        </Text>
      </View>

      {/* Scrollable Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Document Cards */}
        <View style={styles.documentsContainer}>
          {/* Citizenship Card */}
          <View style={styles.documentCard}>
            <View style={styles.documentHeader}>
              <View style={styles.iconContainer}>
                <MaterialIcons
                  name="badge"
                  size={wp('6%')}
                  color="#141414"
                />
              </View>
              <View style={styles.documentInfo}>
                <Text style={styles.documentTitle}>
                  Citizenship Card
                </Text>
                <Text style={styles.documentSubtitle}>
                  Front & Back (required)
                </Text>
              </View>
              {documents.citizenship && (
                <View style={styles.checkmark}>
                  <MaterialIcons
                    name="check"
                    size={wp('4%')}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </View>

            <TouchableOpacity
              style={styles.uploadButton}
              onPress={() => pickDocument('citizenship')}
              activeOpacity={0.7}
            >
              {documents.citizenship ? (
                <Image
                  source={{ uri: documents.citizenship }}
                  style={styles.previewImage}
                />
              ) : (
                <>
                  <MaterialIcons
                    name="cloud-upload"
                    size={wp('12%')}
                    color="#D1D5DB"
                  />
                  <Text style={styles.uploadText}>
                    Tap to upload image
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Profile Photo */}
          <View style={styles.documentCard}>
            <View style={styles.documentHeader}>
              <View style={styles.iconContainer}>
                <MaterialIcons
                  name="face"
                  size={wp('6%')}
                  color="#141414"
                />
              </View>
              <View style={styles.documentInfo}>
                <Text style={styles.documentTitle}>
                  Profile Photo
                </Text>
                <Text style={styles.documentSubtitle}>
                  Clear front-facing photo (required)
                </Text>
              </View>
              {documents.photo && (
                <View style={styles.checkmark}>
                  <MaterialIcons
                    name="check"
                    size={wp('4%')}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </View>

            <TouchableOpacity
              style={styles.uploadButton}
              onPress={() => pickDocument('photo')}
              activeOpacity={0.7}
            >
              {documents.photo ? (
                <Image
                  source={{ uri: documents.photo }}
                  style={styles.previewImage}
                />
              ) : (
                <>
                  <MaterialIcons
                    name="add-a-photo"
                    size={wp('12%')}
                    color="#D1D5DB"
                  />
                  <Text style={styles.uploadText}>
                    Tap to take/upload photo
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Professional License */}
          <View style={styles.documentCard}>
            <View style={styles.documentHeader}>
              <View style={styles.iconContainer}>
                <MaterialIcons
                  name="medical-services"
                  size={wp('6%')}
                  color="#141414"
                />
              </View>
              <View style={styles.documentInfo}>
                <Text style={styles.documentTitle}>
                  Professional License
                </Text>
                <Text style={styles.documentSubtitle}>
                  MBBS, Nursing, etc. (optional)
                </Text>
              </View>
              {documents.license && (
                <View style={styles.checkmark}>
                  <MaterialIcons
                    name="check"
                    size={wp('4%')}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </View>

            <TouchableOpacity
              style={styles.uploadButton}
              onPress={() => pickDocument('license')}
              activeOpacity={0.7}
            >
              {documents.license ? (
                <Image
                  source={{ uri: documents.license }}
                  style={styles.previewImage}
                />
              ) : (
                <>
                  <MaterialIcons
                    name="description"
                    size={wp('12%')}
                    color="#D1D5DB"
                  />
                  <Text style={styles.uploadText}>
                    Tap to upload document
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Guidelines */}
        <View style={styles.guidelinesContainer}>
          <MaterialIcons
            name="warning"
            size={wp('5%')}
            color="#DC2626"
          />
          <Text style={styles.guidelinesText}>
            • Ensure documents are clear and legible{'\n'}
            • File size should be less than 5MB{'\n'}
            • Accepted formats: JPG, PNG, PDF{'\n'}
            • Verification may take 24-48 hours
          </Text>
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            isContinueDisabled && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={isContinueDisabled}
          activeOpacity={0.95}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Text style={styles.continueButtonText}>
                Continue to Profile Setup
              </Text>
              <MaterialIcons
                name="arrow-forward"
                size={wp('5%')}
                color="#FFFFFF"
                style={styles.arrowIcon}
              />
            </>
          )}
        </TouchableOpacity>

        {/* Skip Button */}
        <TouchableOpacity
          style={styles.skipButton}
          onPress={handleSkip}
          disabled={loading}
        >
          <Text style={styles.skipButtonText}>
            Skip for now
          </Text>
        </TouchableOpacity>

        {/* Home Indicator */}

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  statusBarSpacer: {
    height: hp('3%'),
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('3%'),
    backgroundColor: '#FFFFFF',
  },
  progressIndicator: {
    flexDirection: 'row',
    gap: wp('1%'),
    marginBottom: hp('3%'),
  },
  progressActive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: '#141414',
    borderRadius: wp('0.5%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('8%'),
    color: '#141414',
    marginBottom: hp('1%'),
    lineHeight: hp('4.5%'),
  },
  subtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: '#6B7280',
    lineHeight: hp('3%'),
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('25%'),
  },
  documentsContainer: {
    gap: hp('3%'),
    marginBottom: hp('4%'),
  },
  documentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: '#F3F4F6',
    padding: wp('4%'),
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
    backgroundColor: '#F7F7F7',
    borderRadius: wp('3%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  documentInfo: {
    flex: 1,
  },
  documentTitle: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4.5%'),
    color: '#141414',
    marginBottom: hp('0.5%'),
  },
  documentSubtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: '#6B7280',
  },
  checkmark: {
    width: wp('6%'),
    height: wp('6%'),
    borderRadius: wp('3%'),
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadButton: {
    height: hp('18%'),
    backgroundColor: '#F9FAFB',
    borderRadius: wp('3%'),
    borderWidth: 2,
    borderColor: '#E5E7EB',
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
    color: '#9CA3AF',
    marginTop: hp('1%'),
  },
  guidelinesContainer: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderRadius: wp('3%'),
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  guidelinesText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: '#DC2626',
    lineHeight: hp('2.5%'),
    flex: 1,
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  continueButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: '#141414',
    borderRadius: wp('3.5%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#141414',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
    marginBottom: hp('2%'),
  },
  continueButtonDisabled: {
    backgroundColor: '#9CA3AF',
    opacity: 0.7,
  },
  continueButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#FFFFFF',
  },
  arrowIcon: {
    marginLeft: wp('2%'),
  },
  skipButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: 'transparent',
    borderRadius: wp('3.5%'),
    borderWidth: 2,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButtonText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4.5%'),
    color: '#6B7280',
  },
  homeIndicator: {
    width: wp('32%'),
    height: hp('0.4%'),
    backgroundColor: '#E5E7EB',
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('2%'),
  },
  progressInactive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: '#E5E7EB',
    borderRadius: wp('0.5%'),
  },
});

export default DocumentUploadScreen;