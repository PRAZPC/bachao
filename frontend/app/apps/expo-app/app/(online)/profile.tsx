import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { Colors } from '../config/colors';
import Session from '../services/session';
import { useCurrentUser } from '../hooks/useAuth';

export default function ProfilePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('personal');
  const [isEditing, setIsEditing] = useState(false);
  
  // Fetch current user data
  const { data: currentUser, isLoading, error, refetch } = useCurrentUser();

  const [profileInfo, setProfileInfo] = useState({
    name: 'John Doe',
    phone: '+977 98XXXXXXXX',
    email: 'john.doe@example.com',
    address: 'Kathmandu, Nepal',
    emergencyContact: '+977 98XXXXXXXX',
    bloodType: 'O+',
    medicalConditions: 'No known allergies',
    userType: 'User',
    joinDate: 'March 2024',
    totalSOS: 12,
    totalHelped: 8,
  });

  // Update profileInfo when user data is loaded
  useEffect(() => {
    if (currentUser) {
      setProfileInfo(prev => ({
        ...prev,
        name: currentUser.name || 'Not provided',
        phone: currentUser.phone_number || 'Not provided',
        email: currentUser.email || 'Not provided',
        userType: currentUser.role || 'User',
        joinDate: currentUser.created_at ? new Date(currentUser.created_at).toLocaleDateString('en-US', { 
          year: 'numeric', 
          month: 'long' 
        }) : 'Not available',
      }));
    }
  }, [currentUser]);

  const handleGoBack = () => {
    router.back();
  };

  const handleLogout = async () => {
    // No confirm dialog: Alert.alert does nothing on web.
    await Session.logout();
    router.replace('/(auth)/sign-up');
  };

  const handleEdit = () => {
    setIsEditing(!isEditing);
  };

  // Show loading state
  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Show error state
  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={48} color={Colors.error} />
          <Text style={styles.errorText}>Failed to load profile</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const handleSave = () => {
    Alert.alert(
      'Profile Updated',
      'Your profile has been updated successfully!',
      [{ text: 'OK', onPress: () => setIsEditing(false) }]
    );
  };

  const handleFieldChange = (field: string, value: string) => {
    setProfileInfo(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const profileTabs = [
    {
      id: 'personal',
      title: 'Personal',
      icon: 'person',
    },
    {
      id: 'emergency',
      title: 'Emergency',
      icon: 'medical-services',
    },
    {
      id: 'activity',
      title: 'Activity',
      icon: 'history',
    }
  ];

  const renderPersonalInfo = () => (
    <View style={styles.tabContent}>
      <View style={styles.infoCard}>
        <View style={styles.infoRow}>
          <MaterialIcons name="person" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Full Name</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.name}
                onChangeText={(text) => handleFieldChange('name', text)}
                placeholder="Enter your full name"
                placeholderTextColor={Colors.neutral[400]}
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.name}</Text>
            )}
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="phone" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Phone Number</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.phone}
                onChangeText={(text) => handleFieldChange('phone', text)}
                placeholder="Enter your phone number"
                placeholderTextColor={Colors.neutral[400]}
                keyboardType="phone-pad"
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.phone}</Text>
            )}
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="email" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Email Address</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.email}
                onChangeText={(text) => handleFieldChange('email', text)}
                placeholder="Enter your email address"
                placeholderTextColor={Colors.neutral[400]}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.email}</Text>
            )}
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="location-on" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Address</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.address}
                onChangeText={(text) => handleFieldChange('address', text)}
                placeholder="Enter your address"
                placeholderTextColor={Colors.neutral[400]}
                multiline
                numberOfLines={2}
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.address}</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );

  const renderEmergencyInfo = () => (
    <View style={styles.tabContent}>
      <View style={styles.infoCard}>
        <View style={styles.infoRow}>
          <MaterialIcons name="phone-in-talk" size={wp('5%')} color={Colors.medical.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Emergency Contact</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.emergencyContact}
                onChangeText={(text) => handleFieldChange('emergencyContact', text)}
                placeholder="Enter emergency contact number"
                placeholderTextColor={Colors.neutral[400]}
                keyboardType="phone-pad"
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.emergencyContact}</Text>
            )}
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="bloodtype" size={wp('5%')} color={Colors.medical.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Blood Type</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.bloodType}
                onChangeText={(text) => handleFieldChange('bloodType', text)}
                placeholder="Enter your blood type (e.g., O+, A-, B+)"
                placeholderTextColor={Colors.neutral[400]}
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.bloodType}</Text>
            )}
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="local-hospital" size={wp('5%')} color={Colors.medical.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Medical Conditions</Text>
            {isEditing ? (
              <TextInput
                style={styles.editInput}
                value={profileInfo.medicalConditions}
                onChangeText={(text) => handleFieldChange('medicalConditions', text)}
                placeholder="Enter any medical conditions or allergies"
                placeholderTextColor={Colors.neutral[400]}
                multiline
                numberOfLines={3}
              />
            ) : (
              <Text style={styles.infoValue}>{profileInfo.medicalConditions}</Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );

  const renderActivityInfo = () => (
    <View style={styles.tabContent}>
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: Colors.medical.light }]}>
            <MaterialIcons name="emergency" size={wp('6%')} color={Colors.medical.icon} />
          </View>
          <Text style={styles.statNumber}>{profileInfo.totalSOS}</Text>
          <Text style={styles.statLabel}>SOS Sent</Text>
        </View>
        
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: Colors.guardian.light }]}>
            <MaterialIcons name="diversity-3" size={wp('6%')} color={Colors.guardian.icon} />
          </View>
          <Text style={styles.statNumber}>{profileInfo.totalHelped}</Text>
          <Text style={styles.statLabel}>People Helped</Text>
        </View>
      </View>
      
      <View style={styles.infoCard}>
        <View style={styles.infoRow}>
          <MaterialIcons name="shield" size={wp('5%')} color={Colors.guardian.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>User Type</Text>
            <Text style={styles.infoValue}>{profileInfo.userType}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="calendar-today" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Joined</Text>
            <Text style={styles.infoValue}>{profileInfo.joinDate}</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Custom Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
          <MaterialIcons name="arrow-back" size={wp('6%')} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <TouchableOpacity style={styles.editButton} onPress={isEditing ? handleSave : handleEdit}>
          <MaterialIcons 
            name={isEditing ? "save" : "edit"} 
            size={wp('5%')} 
            color={Colors.primary} 
          />
        </TouchableOpacity>
      </View>

      {/* Profile Avatar and Basic Info */}
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <MaterialIcons name="person" size={wp('12%')} color={Colors.neutral[400]} />
          </View>
        </View>
        <Text style={styles.profileName}>{profileInfo.name}</Text>
        <Text style={styles.profilePhone}>{profileInfo.phone}</Text>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        {profileTabs.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[
              styles.tabButton,
              activeTab === tab.id && styles.activeTabButton
            ]}
            onPress={() => setActiveTab(tab.id)}
          >
            <MaterialIcons 
              name={tab.icon as any} 
              size={wp('5%')} 
              color={activeTab === tab.id ? Colors.primary : Colors.neutral[400]} 
            />
            <Text style={[
              styles.tabText,
              activeTab === tab.id && styles.activeTabText
            ]}>
              {tab.title}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tab Content */}
      <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        {activeTab === 'personal' && renderPersonalInfo()}
        {activeTab === 'emergency' && renderEmergencyInfo()}
        {activeTab === 'activity' && renderActivityInfo()}

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} accessibilityRole="button">
          <MaterialIcons name="logout" size={wp('5%')} color={Colors.accentRed} />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('2%'),
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  backButton: {
    padding: wp('2%'),
  },
  headerTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  editButton: {
    padding: wp('2%'),
  },
  profileHeader: {
    alignItems: 'center',
    paddingVertical: hp('3%'),
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  avatarContainer: {
    marginBottom: hp('1.5%'),
  },
  avatar: {
    width: wp('20%'),
    height: wp('20%'),
    borderRadius: wp('10%'),
    backgroundColor: Colors.neutral[100],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.primary,
  },
  profileName: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  profilePhone: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('4%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: hp('1.5%'),
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
    marginTop: hp('0.3%'),
  },
  activeTabText: {
    fontFamily: 'PublicSans_700Bold',
    color: Colors.primary,
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  tabContent: {
    padding: wp('4%'),
  },
  infoCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: wp('4%'),
    marginBottom: hp('2%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp('1.5%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  infoTextContainer: {
    flex: 1,
    marginLeft: wp('3%'),
  },
  infoLabel: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginBottom: hp('0.3%'),
  },
  infoValue: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: hp('2%'),
  },
  statCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: wp('4%'),
    alignItems: 'center',
    flex: 0.48,
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  statIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1%'),
  },
  statNumber: {
    fontSize: wp('6%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  statLabel: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    textAlign: 'center',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp('2%'),
    marginHorizontal: wp('4%'),
    marginVertical: hp('3%'),
    paddingVertical: hp('1.6%'),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentRed,
    backgroundColor: Colors.surfaceLight,
  },
  logoutText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.accentRed,
  },
  editInput: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('1%'),
    backgroundColor: Colors.backgroundLight,
    marginTop: hp('0.5%'),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
  },
  loadingText: {
    marginTop: hp('2%'),
    fontSize: wp('4%'),
    color: Colors.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: wp('8%'),
  },
  errorText: {
    marginTop: hp('2%'),
    fontSize: wp('4%'),
    color: Colors.error,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: hp('3%'),
    backgroundColor: Colors.primary,
    paddingHorizontal: wp('6%'),
    paddingVertical: hp('1.5%'),
    borderRadius: wp('3%'),
  },
  retryButtonText: {
    color: Colors.white,
    fontSize: wp('4%'),
    fontWeight: '600',
  },
});