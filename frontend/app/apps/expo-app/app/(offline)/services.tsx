// frontend/app/expo-apps/app/(offline)/services.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Dimensions,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { BlurView } from 'expo-blur';
import SearchBar from '../../components/SearchBar';
import { Button } from '../../components/ui';
import { EMERGENCY_TYPES, getEmergencyNumber } from '../data/emergencyData';
import { LocationService, type CachedLocation } from '../services/locationService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Additional emergency services data
const ADDITIONAL_SERVICES = [
  {
    id: 'ambulance',
    title: 'Ambulance',
    description: 'Emergency medical transport',
    phoneNumber: '102',
    icon: 'ambulance' as const,
    color: '#DC2626',
    lightColor: '#FEF2F2',
  },
  {
    id: 'police',
    title: 'Police',
    description: 'Law enforcement and security',
    phoneNumber: '100',
    icon: 'local-police' as const,
    color: '#2563EB',
    lightColor: '#EFF6FF',
  },
  {
    id: 'fire',
    title: 'Fire Department',
    description: 'Fire rescue and emergency',
    phoneNumber: '101',
    icon: 'local-fire-department' as const,
    color: '#EA580C',
    lightColor: '#FFEDD5',
  },
  {
    id: 'disaster',
    title: 'Disaster Management',
    description: 'Natural disaster response',
    phoneNumber: '1144',
    icon: 'flood' as const,
    color: '#059669',
    lightColor: '#ECFDF5',
  },
  {
    id: 'women',
    title: 'Women Helpline',
    description: 'Safety and protection',
    phoneNumber: '1098',
    icon: 'shield' as const,
    color: '#DB2777',
    lightColor: '#FCE7F3',
  },
  {
    id: 'general',
    title: 'General Emergency',
    description: 'All emergency services',
    phoneNumber: '112',
    icon: 'emergency' as const,
    color: '#7C3AED',
    lightColor: '#F5F3FF',
  },
  {
    id: 'traffic',
    title: 'Traffic Police',
    description: 'Road accidents and traffic',
    phoneNumber: '103',
    icon: 'traffic' as const,
    color: '#D97706',
    lightColor: '#FEF3C7',
  },
  {
    id: 'child',
    title: 'Child Helpline',
    description: 'Child protection services',
    phoneNumber: '1098',
    icon: 'child-care' as const,
    color: '#0EA5E9',
    lightColor: '#F0F9FF',
  },
];

const OTHER_IMPORTANT_CONTACTS = [
  {
    id: 'electricity',
    title: 'Electricity Emergency',
    phoneNumber: '+977-1-415314',
    icon: 'bolt' as const,
    color: '#F59E0B',
  },
  {
    id: 'water',
    title: 'Water Supply',
    phoneNumber: '+977-1-422160',
    icon: 'water-drop' as const,
    color: '#0EA5E9',
  },
  {
    id: 'gas',
    title: 'Gas Leak Emergency',
    phoneNumber: '+977-1-426020',
    icon: 'gas-meter' as const,
    color: '#059669',
  },
  {
    id: 'tourist',
    title: 'Tourist Police',
    phoneNumber: '+977-1-424704',
    icon: 'travel-explore' as const,
    color: '#7C3AED',
  },
  {
    id: 'missing',
    title: 'Missing Persons',
    phoneNumber: '+977-1-441278',
    icon: 'person-search' as const,
    color: '#DB2777',
  },
  {
    id: 'crime',
    title: 'Crime Investigation',
    phoneNumber: '+977-1-441121',
    icon: 'search' as const,
    color: '#1E293B',
  },
];

const ServicesScreen = () => {
  const router = useRouter();
  const [vibrationAnim, setVibrationAnim] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentLocation, setCurrentLocation] = useState<CachedLocation | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const { isOnline } = useNetworkStatus();

  // Bounce animation for vibration icon
  useEffect(() => {
    const interval = setInterval(() => {
      setVibrationAnim(prev => (prev === 0 ? 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Load location on component mount
  useEffect(() => {
    loadLocation();
  }, []);

  const loadLocation = async () => {
    try {
      setIsLoadingLocation(true);
      const location = await LocationService.getCurrentLocation();
      setCurrentLocation(location);
      updateLastUpdatedText(location.timestamp);
    } catch (error) {
      console.error('Error loading location:', error);
      const defaultLocation = LocationService.getDefaultLocation();
      setCurrentLocation(defaultLocation);
      updateLastUpdatedText(defaultLocation.timestamp);
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const updateLastUpdatedText = (timestamp: number) => {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) {
      setLastUpdated('Just now');
    } else if (minutes < 60) {
      setLastUpdated(`${minutes}m ago`);
    } else if (hours < 24) {
      setLastUpdated(`${hours}h ago`);
    } else if (days < 7) {
      setLastUpdated(`${days}d ago`);
    } else {
      setLastUpdated('A while ago');
    }
  };

  const handleCallPress = (phoneNumber: string) => {
    const cleanNumber = phoneNumber.replace(/[-\s]/g, '');
    const phoneUrl = `tel:${cleanNumber}`;
    
    Alert.alert(
      'Call Emergency Service',
      `Do you want to call ${phoneNumber}?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Call',
          onPress: async () => {
            try {
              const canOpen = await Linking.canOpenURL(phoneUrl);
              if (canOpen) {
                await Linking.openURL(phoneUrl);
              } else {
                Alert.alert('Error', 'Cannot make phone calls on this device.');
              }
            } catch (error) {
              console.error('Error opening phone:', error);
              Alert.alert('Error', 'Failed to make the call.');
            }
          },
        },
      ]
    );
  };

  const handleBack = () => {
    router.back();
  };

  // Filter services based on search
  const filteredMainServices = ADDITIONAL_SERVICES.filter(service =>
    service.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    service.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
    service.phoneNumber.includes(searchQuery)
  );

  const filteredOtherContacts = OTHER_IMPORTANT_CONTACTS.filter(contact =>
    contact.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    contact.phoneNumber.includes(searchQuery)
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="rgba(242, 242, 247, 0.8)" />
      
      {/* Header with blur effect */}
      {Platform.OS === 'ios' ? (
        <BlurView intensity={80} tint="light" style={styles.header}>
          <View style={styles.headerContent}>

            <View style={styles.shakeSosContainer}>
              <MaterialIcons
                name="vibration"
                size={wp('4.5%')}
                color={Colors.neutral[500]}
                style={{ transform: [{ translateY: vibrationAnim * -2 }] }}
              />
              <Text style={styles.shakeSosText}>Shake to SOS</Text>
            </View>
          </View>
        </BlurView>
      ) : (
        <View style={[styles.header, styles.androidHeader]}>
          <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
              <View>
                <Text style={styles.appName}>Bachau<Text style={styles.appNameDot}>.</Text></Text>
                <View style={styles.offlineIndicator}>
                  <View style={[styles.offlineDot, { 
                    backgroundColor: isOnline ? '#10B981' : '#F59E0B',
                    transform: [{ scale: vibrationAnim === 0 ? 1 : 1.2 }] 
                  }]} />
                  <Text style={[styles.offlineText, { color: isOnline ? '#10B981' : Colors.neutral[500] }]}>
                    {isOnline ? 'Online' : 'Offline Mode'}
                  </Text>
                </View>
              </View>
            </View>
            <View style={styles.shakeSosContainer}>
              <MaterialIcons
                name="vibration"
                size={wp('4.5%')}
                color={Colors.neutral[500]}
                style={{ transform: [{ translateY: vibrationAnim * -2 }] }}
              />
              <Text style={styles.shakeSosText}>Shake to SOS</Text>
            </View>
          </View>
        </View>
      )}

      

      {/* Main Content */}
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

        <Button label="Report an emergency" variant="danger" fullWidth
          onPress={() => router.push('/(offline)/emergency-type')} />

        {/* Location Information */}
        <View style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <MaterialIcons
              name="location-on"
              size={wp('4%')}
              color={Colors.accentRed}
            />
            <Text style={styles.locationTitle}>Your Current Location</Text>
          </View>
          <Text style={styles.locationText}>
            {isLoadingLocation ? 'Getting location...' : 
             currentLocation?.address || 'Unknown Location'}
          </Text>
          {!isLoadingLocation && currentLocation && (
            <Text style={styles.locationCoordinates}>
              {currentLocation.latitude.toFixed(6)}°, {currentLocation.longitude.toFixed(6)}°
            </Text>
          )}
        </View>


        {/* Search Bar */}
        <SearchBar
          placeholder="Search emergency services..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchBar}
        />

        {/* Main Emergency Services */}
        <View style={styles.section}>
          <View style={styles.servicesGrid}>
            {filteredMainServices.map((service) => (
              <TouchableOpacity
                key={service.id}
                style={styles.serviceCard}
                onPress={() => handleCallPress(service.phoneNumber)}
                activeOpacity={0.7}
              >
                <View style={styles.serviceCardContent}>
                  <View style={[styles.serviceIconContainer, { backgroundColor: service.lightColor }]}>
                    <MaterialIcons
                      name={service.icon as any}
                      size={wp('6.5%')}
                      color={service.color}
                    />
                  </View>
                  
                  <View style={styles.serviceInfo}>
                    <Text style={styles.serviceTitle}>{service.title}</Text>
                    <Text style={styles.serviceDescription} numberOfLines={2}>
                      {service.description}
                    </Text>
                    
                    <View style={styles.phoneContainer}>
                      <Text style={[styles.phoneNumber, { color: service.color }]}>
                        {service.phoneNumber}
                      </Text>
                    </View>
                  </View>
                </View>
                
                <View style={[styles.callIndicator, { backgroundColor: service.color }]}>
                  <MaterialIcons
                    name="call"
                    size={wp('4%')}
                    color={Colors.white}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Other Important Contacts */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Other Important Contacts</Text>
          <Text style={styles.sectionDescription}>
            Additional government and emergency services
          </Text>
          
          <View style={styles.otherContactsList}>
            {filteredOtherContacts.map((contact) => (
              <TouchableOpacity
                key={contact.id}
                style={styles.otherContactCard}
                onPress={() => handleCallPress(contact.phoneNumber)}
                activeOpacity={0.7}
              >
                <View style={styles.otherContactContent}>
                  <View style={[styles.otherContactIcon, { backgroundColor: Colors.white }]}>
                    <MaterialIcons
                      name={contact.icon}
                      size={wp('5.5%')}
                      color={contact.color}
                    />
                  </View>
                  
                  <View style={styles.otherContactInfo}>
                    <Text style={styles.otherContactTitle}>{contact.title}</Text>
                    <Text style={[styles.otherContactPhone, { color: contact.color }]}>
                      {contact.phoneNumber}
                    </Text>
                  </View>
                </View>
                
                <View style={[styles.otherContactCall, { backgroundColor: contact.color }]}>
                  <MaterialIcons
                    name="call"
                    size={wp('4%')}
                    color={Colors.white}
                  />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Information Section */}
        <View style={styles.infoSection}>
          <MaterialIcons
            name="info"
            size={wp('5%')}
            color={Colors.neutral[500]}
          />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>Important Information</Text>
            <Text style={styles.infoText}>
              • Emergency calls are free from any phone{'\n'}
              • Provide clear location and emergency details{'\n'}
              • Stay on the line until help is dispatched{'\n'}
              • Do not make false emergency calls
            </Text>
          </View>
        </View>


      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomContainer}>
        <View style={styles.bottomNav}>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={() => router.push('/(offline)/emergency-type')}
          >
            <MaterialIcons
              name="home"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="phone"
              size={wp('6%')}
              color={Colors.textPrimary}
            />
            <Text style={styles.navTextActive}>Services</Text>
          </TouchableOpacity>
        </View>
        
        <View style={styles.safeAreaBottom} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 20,
    paddingBottom: 8,
    paddingHorizontal: wp('6%'),
    overflow: 'hidden',
  },
  androidHeader: {
    backgroundColor: Colors.backgroundLight + 'CC',
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('3%'),
  },
  backButton: {
    width: wp('8%'),
    height: wp('8%'),
    borderRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  appName: {
    fontSize: wp('6%'),
    fontFamily: 'PublicSans_800ExtraBold',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
    lineHeight: wp('6.5%'),
  },
  appNameDot: {
    color: Colors.accentRed,
  },
  offlineIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: hp('0.5%'),
    gap: wp('1%'),
  },
  offlineDot: {
    width: wp('1.8%'),
    height: wp('1.8%'),
    borderRadius: wp('0.9%'),
  },
  offlineText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  shakeSosContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('1%'),
    borderRadius: wp('50%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    gap: wp('2%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  shakeSosText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
  },
  scrollView: {
    flex: 1,
    marginTop: Platform.OS === 'ios' ? 100 : 80,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('30%'),
  },
  headerSection: {
    marginBottom: hp('3%'),
  },
  pageTitle: {
    fontSize: wp('6%'),
    fontFamily: 'PublicSans_800ExtraBold',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
    marginBottom: hp('0.5%'),
  },
  pageSubtitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    lineHeight: hp('2.5%'),
  },
  searchBar: {
    marginBottom: hp('3%'),
  },
  section: {
    marginBottom: hp('4%'),
  },
  sectionTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  sectionDescription: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginBottom: hp('2%'),
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: wp('3%'),
  },
  serviceCard: {
    width: wp('42%'),
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    position: 'relative',
    overflow: 'hidden',
  },
  serviceCardContent: {
    flex: 1,
  },
  serviceIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1.5%'),
  },
  serviceIconContainer: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1.5%'),
  },
  serviceContent: {
    flex: 1,
  },
  serviceInfo: {
    flex: 1,
  },
  serviceTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  serviceDescription: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginBottom: hp('1.5%'),
    lineHeight: hp('2.2%'),
  },
  phoneNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('1%'),
    gap: wp('1.5%'),
  },
  phoneContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('1.5%'),
    marginBottom: hp('0.5%'),
  },
  phoneNumber: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    letterSpacing: 0.3,
  },
  callButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: hp('0.8%'),
    paddingHorizontal: wp('3%'),
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  callButtonText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  callIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: wp('10%'),
    height: wp('10%'),
    borderTopLeftRadius: wp('4%'),
    borderBottomRightRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.white,
  },
  contactsList: {
    gap: hp('1%'),
  },
  otherContactsList: {
    gap: hp('1.5%'),
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  otherContactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    overflow: 'hidden',
    position: 'relative',
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: wp('3%'),
  },
  otherContactContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: wp('3%'),
  },
  contactIcon: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  otherContactIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactInfo: {
    flex: 1,
  },
  otherContactInfo: {
    flex: 1,
  },
  contactTitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  otherContactTitle: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  contactPhone: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[500],
  },
  otherContactPhone: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  contactCallButton: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: wp('2%'),
  },
  otherContactCall: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: wp('2%'),
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('5%'),
    padding: wp('4%'),
    marginBottom: hp('4%'),
    gap: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
  },
  infoText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[600],
    lineHeight: hp('2.5%'),
  },
  locationCard: {
    backgroundColor: Colors.surfaceDark,
    borderRadius: wp('5%'),
    padding: wp('5%'),
    borderWidth: 1,
    borderColor: Colors.neutral[800],
    marginBottom: hp('3%'),
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('1%'),
    gap: wp('2%'),
  },
  locationTitle: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[300],
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  locationText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    marginBottom: hp('0.5%'),
    lineHeight: hp('2.5%'),
  },
  locationCoordinates: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[300],
    marginBottom: hp('1%'),
  },
  locationNote: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
    fontStyle: 'italic',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: hp('8%'),
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('2%'),
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: hp('1%'),
  },
  navText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
    marginTop: hp('0.3%'),
  },
  navTextActive: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginTop: hp('0.3%'),
  },
  safeAreaBottom: {
    height: Platform.OS === 'ios' ? hp('2%') : 0,
    backgroundColor: Colors.surfaceLight,
  },
});

export default ServicesScreen;