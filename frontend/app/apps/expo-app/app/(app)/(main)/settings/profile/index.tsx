import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Alert,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { Colors } from '../../../../config/colors';

export default function ProfileSettingsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('personal');

  const profileInfo = {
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
  };

  const handleGoBack = () => {
    router.back();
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
            <Text style={styles.infoValue}>{profileInfo.name}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="phone" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Phone Number</Text>
            <Text style={styles.infoValue}>{profileInfo.phone}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="email" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Email Address</Text>
            <Text style={styles.infoValue}>{profileInfo.email}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="location-on" size={wp('5%')} color={Colors.textPrimary} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Address</Text>
            <Text style={styles.infoValue}>{profileInfo.address}</Text>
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
            <Text style={styles.infoValue}>{profileInfo.emergencyContact}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="bloodtype" size={wp('5%')} color={Colors.medical.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Blood Type</Text>
            <Text style={styles.infoValue}>{profileInfo.bloodType}</Text>
          </View>
        </View>
        
        <View style={styles.infoRow}>
          <MaterialIcons name="local-hospital" size={wp('5%')} color={Colors.medical.icon} />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoLabel}>Medical Conditions</Text>
            <Text style={styles.infoValue}>{profileInfo.medicalConditions}</Text>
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
      
      <Stack.Screen
        options={{
          title: 'Profile',
          headerShown: false,
        }}
      />

      {/* Custom Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
          <MaterialIcons name="arrow-back" size={wp('6%')} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <TouchableOpacity style={styles.editButton}>
          <MaterialIcons name="edit" size={wp('5%')} color={Colors.primary} />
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
});
