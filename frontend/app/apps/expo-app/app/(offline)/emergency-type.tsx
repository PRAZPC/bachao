// frontend/app/expo-apps/app/(offline)/emergency-type.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  ImageBackground,
  Dimensions,
  Platform,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { colors, spacing, typography } from '../config/theme';
import { BlurView } from 'expo-blur';
import SearchBar from '../../components/SearchBar';
import { 
  EMERGENCY_TYPES, 
  filterEmergencyTypes,
  type EmergencyTypeId 
} from '../data/emergencyData';
import { LocationService, type CachedLocation } from '../services/locationService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const EmergencyTypeScreen = () => {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [vibrationAnim, setVibrationAnim] = useState(0);
  const [isPressingCard, setIsPressingCard] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentLocation, setCurrentLocation] = useState<CachedLocation | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const { isOnline, canReachInternet, isChecking } = useNetworkStatus();

  useEffect(() => {
    if (reduced) {
      setVibrationAnim(0);
      return;
    }
    const interval = setInterval(() => {
      setVibrationAnim(prev => (prev === 0 ? 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [reduced]);

  // Load location on component mount
  useEffect(() => {
    loadLocation();
  }, []);

  // Refresh location when coming back online
  useEffect(() => {
    if (isOnline) {
      console.log('Online, refreshing location cache');
      loadLocation(true); // Force refresh when online
    }
  }, [isOnline]);

  const loadLocation = async (forceRefresh = false) => {
    try {
      setIsLoadingLocation(true);
      
      let location: CachedLocation;
      if (forceRefresh && isOnline) {
        // Force refresh when online
        location = await LocationService.forceUpdateLocation();
      } else {
        // Use cached location with smart logic
        location = await LocationService.getCurrentLocation();
      }
      
      const fallback = LocationService.getDefaultLocation();
      const available = location.latitude !== fallback.latitude || location.longitude !== fallback.longitude;
      setCurrentLocation(available ? location : null);
      if (available) updateLastUpdatedText(location.timestamp);
      
    } catch (error) {
      console.error('Error loading location:', error);
      setCurrentLocation(null);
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

  const handleEmergencySelect = (typeId: EmergencyTypeId) => {
    router.push({
      pathname: '/(offline)/sos-preview',
      params: { type: typeId }
    });
  };

  const handleRefreshLocation = async () => {
    if (isOnline) {
      await loadLocation(true);
    } else {
      // Show message that refresh requires internet
      console.log('Refresh requires internet connection');
    }
  };

  const headerBrand = (
    <View style={styles.brandRow}>
      {router.canGoBack() && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <MaterialIcons name="arrow-back" size={24} color={colors.bg} />
        </TouchableOpacity>
      )}
      <Text style={styles.appName}>Bachau<Text style={styles.appNameDot}>.</Text></Text>
    </View>
  );

  // Filter emergency types based on search
  const filteredEmergencyTypes = filterEmergencyTypes(searchQuery);

  // Calculate card dimensions
  const CARD_CONTAINER_WIDTH = SCREEN_WIDTH - wp('6%') * 2;
  const CARD_WIDTH = (CARD_CONTAINER_WIDTH - wp('3%')) / 2;
  const CARD_HEIGHT = CARD_WIDTH;

  // Get location display info
  const locationDisplay = currentLocation 
    ? { ...LocationService.getLocationDisplay(currentLocation), displayText: currentLocation.address }
    : { displayText: 'Location unavailable', showCoordinates: false, accuracy: 'Unknown' };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="rgba(242, 242, 247, 0.8)" />
      
      {/* Header with blur effect */}
      {Platform.OS === 'ios' ? (
        <BlurView intensity={80} tint="light" style={styles.header}>
          <View style={styles.headerContent}>
            <View>
              {headerBrand}
              <View style={styles.offlineIndicator}>
                <View style={[styles.offlineDot, { 
                  backgroundColor: isOnline ? '#10B981' : '#F59E0B',
                  transform: [{ scale: vibrationAnim === 0 ? 1 : 1.2 }] 
                }]} />
                <Text style={[styles.offlineText, { color: isOnline ? '#10B981' : Colors.neutral[500] }]}>
                  {isOnline ? 'Online' : 'Offline Mode'}
                </Text>
                {isOnline && (
                  <View style={styles.syncStatus}>
                    <MaterialIcons
                      name="sync"
                      size={wp('2.5%')}
                      color="#10B981"
                    />
                    <Text style={styles.syncText}>Syncing</Text>
                  </View>
                )}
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
        </BlurView>
      ) : (
        <View style={[styles.header, styles.androidHeader]}>
          <View style={styles.headerContent}>
            <View>
              {headerBrand}
              <View style={styles.offlineIndicator}>
                <View style={[styles.offlineDot, { 
                  backgroundColor: isOnline ? '#10B981' : '#F59E0B',
                  transform: [{ scale: vibrationAnim === 0 ? 1 : 1.2 }] 
                }]} />
                <Text style={[styles.offlineText, { color: isOnline ? '#10B981' : Colors.neutral[500] }]}>
                  {isOnline ? 'Online' : 'Offline Mode'}
                </Text>
                {isOnline && (
                  <View style={styles.syncStatus}>
                    <MaterialIcons
                      name="sync"
                      size={wp('2.5%')}
                      color="#10B981"
                    />
                    <Text style={styles.syncText}>Syncing</Text>
                  </View>
                )}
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
        {/* Location Card */}
        <View style={styles.locationCard}>
          <ImageBackground
            source={{ uri: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAeae1CRJN6Rg1Y1ZixZzu6esPQXuJbgcSY_zNRha_R3YoN2_iaoV_AFBBfMlkMhnGEC6Hj2icdY14cOl9E6NtHSXC94E_HZpL4isactI1jdw2WtmG52ZVjvqOOlSAQH-i5dNg42UbYfjlREEhPQMffUbSADQ8igIXqsCxzuOyYAyIZ7PahZQpiD18_QvegC7jDXCkwJthjvoXuoMM5n4th5Ks9oS7-vc_XHFYf3wSVNOsZgkS1tpE0uYzQ6ATsKbiEbStXkckQTN0' }}
            style={styles.locationBackground}
            imageStyle={[styles.locationBackgroundImage, { opacity: 0.4 }]}
            resizeMode="cover"
          >
            <View style={styles.locationGradient} />
            <View style={styles.locationContent}>
              <View style={styles.locationLeft}>
                <View style={styles.locationHeader}>
                  <Text style={styles.locationLabel}>Current Location</Text>
                  <TouchableOpacity 
                    onPress={handleRefreshLocation}
                    disabled={!isOnline || isLoadingLocation}
                    style={styles.refreshButton}
                  >
                    <MaterialIcons
                      name="refresh"
                      size={wp('3.5%')}
                      color={isOnline ? Colors.white : Colors.neutral[400]}
                      style={isLoadingLocation ? styles.refreshSpinning : undefined}
                    />
                  </TouchableOpacity>
                </View>
                <View style={styles.locationRow}>
                  <MaterialIcons
                    name={locationDisplay.showCoordinates ? "gps-fixed" : "location-on"}
                    size={wp('3.5%')}
                    color={Colors.accentRed}
                  />
                  <View style={styles.locationTextContainer}>
                    <Text style={styles.locationText} numberOfLines={2}>
                      {isLoadingLocation ? 'Getting location...' : locationDisplay.displayText}
                    </Text>
                    {!isLoadingLocation && currentLocation && (
                      <View style={styles.locationMeta}>
                        <Text style={styles.lastUpdated}>
                          {lastUpdated} • {locationDisplay.accuracy}
                        </Text>
                            
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </View>
          </ImageBackground>
        </View>

        {/* Emergency Types */}
        <View style={styles.searchSection}>
          <Text style={styles.sectionTitle}>Choose an emergency type</Text>
          {!isChecking && !canReachInternet && (
            <Text style={styles.deliveryHint}>
              Review your report here, then tap Send in Messages.
            </Text>
          )}
          <SearchBar
            placeholder="Search emergency types..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={styles.searchBar}
          />
        </View>
        
        <View style={[styles.gridContainer, { width: CARD_CONTAINER_WIDTH }]}>
          {filteredEmergencyTypes.map((type) => (
            <TouchableOpacity
              key={type.id}
              style={[
                styles.emergencyCard, 
                { 
                  width: CARD_WIDTH,
                  height: CARD_HEIGHT,
                  transform: [{ scale: isPressingCard === type.id ? 0.98 : 1 }]
                }
              ]}
              onPressIn={() => setIsPressingCard(type.id)}
              onPressOut={() => setIsPressingCard(null)}
              accessibilityRole="button"
              accessibilityLabel={type.title}
              accessibilityHint="Opens your report for review"
              onPress={() => handleEmergencySelect(type.id)}
              activeOpacity={1}
            >
              <View style={[
                styles.iconCircle, 
                { backgroundColor: type.lightColor }
              ]}>
                <MaterialIcons
                  name={type.icon as any}
                  size={wp('5.5%')}
                  color={type.color}
                />
              </View>
              <View style={styles.emergencyTextContainer}>
                <Text style={styles.emergencyTitle}>{type.title}</Text>
                <Text style={styles.emergencySubtitle}>{type.subtitle}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
      <View style={styles.bottomContainer}>
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="home"
              size={wp('6%')}
              color={Colors.textPrimary}
            />
            <Text style={styles.navTextActive}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}  onPress={() => router.push('/(offline)/services')}>
            <MaterialIcons
              name="phone"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Services</Text>
          </TouchableOpacity>
        </View>
        
        <View style={styles.safeAreaBottom} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  backButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deliveryHint: { ...typography.body, color: colors.bg, marginBottom: spacing.sm },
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
  syncStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: wp('1.5%'),
    paddingVertical: hp('0.2%'),
    borderRadius: wp('1%'),
    gap: wp('0.5%'),
  },
  syncText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: '#10B981',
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
  locationCard: {
    height: hp('15%'),
    borderRadius: wp('5%'),
    overflow: 'hidden',
    marginTop: hp('1%'),
    marginBottom: hp('4%'),
    backgroundColor: Colors.surfaceDark,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  locationBackground: {
    flex: 1,
  },
  locationBackgroundImage: {
    opacity: 0.4,
  },
  locationGradient: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  locationContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp('5%'),
  },
  locationLeft: {
    flex: 1,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp('1%'),
  },
  locationLabel: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[300],
  },
  refreshButton: {
    padding: wp('1%'),
  },
  refreshSpinning: {
    transform: [{ rotate: '360deg' }],
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: wp('2%'),
  },
  locationTextContainer: {
    flex: 1,
  },
  locationText: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    letterSpacing: -0.3,
    lineHeight: hp('2.8%'),
    marginBottom: hp('0.5%'),
  },
  locationMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('2%'),
  },
  lastUpdated: {
    fontSize: wp('2.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[300],
  },
  coordinatesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: wp('1.5%'),
    paddingVertical: hp('0.3%'),
    borderRadius: wp('1%'),
    gap: wp('0.5%'),
  },
  coordinatesBadgeText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: '#F59E0B',
  },
  locationStatus: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineStatus: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.5%'),
    borderRadius: wp('2%'),
  },
  onlineStatusText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: '#10B981',
    marginTop: hp('0.2%'),
  },
  offlineStatus: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.5%'),
    borderRadius: wp('2%'),
  },
  offlineStatusText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: '#F59E0B',
    marginTop: hp('0.2%'),
  },
  sectionTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('2%'),
  },
  searchSection: {
    marginBottom: hp('2%'),
  },
  searchBar: {
    marginBottom: hp('2%'),
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  emergencyCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('1.5%'),
    borderWidth: 1,
    borderColor: 'transparent',
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  iconCircle: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('2%'),
  },
  emergencyTextContainer: {
    alignItems: 'flex-start',
  },
  emergencyTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  emergencySubtitle: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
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

export default EmergencyTypeScreen;