import { coordinatesText } from '../services/placeName';
// frontend/app/expo-apps/app/(online)/sub-emergency.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  Dimensions,
  Platform,
  Image,
  ImageBackground,
  Animated,
  PanResponder,
  ScrollView,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { BlurView } from 'expo-blur';
import SearchBar from '../../components/SearchBar';
import IncidentMap from '../../components/IncidentMap';
import type { MapPin } from '../services/mapHtml';
import { LocationService } from '../services/locationService';
import { 
  EMERGENCY_TYPES, 
  SUB_EMERGENCY_TYPES, 
  getEmergencyTypeById,
  getSubEmergencyTypes,
  filterSubEmergencyTypes,
  type EmergencyTypeId 
} from '../data/emergencyData';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Bottom sheet heights
const BOTTOM_SHEET_MAX_HEIGHT = hp('65%');
const BOTTOM_SHEET_MIN_HEIGHT = hp('25%');

// Free public API image URLs for different emergency types
const EMERGENCY_IMAGES = {
  medical: [
    'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h-200&fit=crop',
    'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1551601651-2a8555f1a136?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1559757175-0eb30cd8c063?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1551632436-cbf8dd35adfa?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=400&h=200&fit=crop'
  ],
  police: [
    'https://images.unsplash.com/photo-1587017538237-6086576c3a6b?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1590845947675-c6e02a11c8e9?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1531259683007-016a7b628fc3?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1586773860418-dc22f8b874bc?w=400&h=200&fit=crop'
  ],
  fire: [
    'https://images.unsplash.com/photo-1544099858-75feeb57f01b?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1583160247711-2191776b4b91?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1589652717521-10c0d092dea9?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1548802673-380ab8ebc7b7?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1600854350777-4e8dab7b56e8?w=400&h=200&fit=crop'
  ],
  guardian: [
    'https://images.unsplash.com/photo-1534536281715-e28d76689b4d?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1543269865-cbf427effbad?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1551836026-d5c2c5af78e4?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400&h=200&fit=crop'
  ],
  disaster: [
    'https://images.unsplash.com/photo-1589656966895-2f33e7653819?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1501696461415-6bd6660c6742?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1536935338788-846bb9981813?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1506259091721-347e791bab0f?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1505672678657-cc7037095e60?w=400&h=200&fit=crop'
  ],
  safety: [
    'https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1551376347-075b0121a65b?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1579684441540-d84ff03f4eaa?w=400&h=200&fit=crop',
    'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=200&fit=crop'
  ]
};

// Get random image for emergency type
const getRandomImage = (emergencyTypeId: EmergencyTypeId, index: number) => {
  const images = EMERGENCY_IMAGES[emergencyTypeId] || EMERGENCY_IMAGES.medical;
  return images[index % images.length];
};

const OnlineSubEmergencyScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { isOnline } = useNetworkStatus();
  
  // Try to get emergency type from params, otherwise default to medical
  const emergencyTypeId = (params.type as EmergencyTypeId) || 'medical';
  const [vibrationAnim, setVibrationAnim] = useState(0);
  const [isPressingCard, setIsPressingCard] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [userLocation, setUserLocation] = useState<{latitude: number, longitude: number}>({
    latitude: 27.7172,
    longitude: 85.3242
  });
  const [isExpanded, setIsExpanded] = useState(true);
  const [mapZoom, setMapZoom] = useState(14);
  const [currentAddress, setCurrentAddress] = useState('Finding location…');
  const [userPoint, setUserPoint] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locateToken, setLocateToken] = useState(0);
  // The blue "You" pin shows only a real position, never the Kathmandu default.
  const markUserPoint = (loc: { latitude: number; longitude: number }) => {
    const d = LocationService.getDefaultLocation();
    const isDefault = loc.latitude === d.latitude && loc.longitude === d.longitude;
    setUserPoint(isDefault ? null : { latitude: loc.latitude, longitude: loc.longitude });
    return !isDefault;
  };
  const mePins: MapPin[] = userPoint
    ? [{ id: 'me', kind: 'me', lat: userPoint.latitude, lng: userPoint.longitude, title: 'You' }]
    : [];
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  
  const animatedHeight = useRef(new Animated.Value(BOTTOM_SHEET_MAX_HEIGHT)).current;
  const lastHeight = useRef(BOTTOM_SHEET_MAX_HEIGHT);

  // Get emergency type details from centralized data
  const emergencyType = getEmergencyTypeById(emergencyTypeId);

  // Get all sub-emergencies for this type
  const allSubEmergencies = getSubEmergencyTypes(emergencyTypeId);
  
  // Filter based on search
  const filteredSubEmergencies = filterSubEmergencyTypes(emergencyTypeId, searchQuery);

  useEffect(() => {
    loadUserLocation();
  }, []);

  const loadUserLocation = async () => {
    try {
      setIsLoadingLocation(true);
      const location = await LocationService.getCurrentLocation();
      
      setUserLocation({
        latitude: location.latitude,
        longitude: location.longitude
      });
      setCurrentAddress(markUserPoint(location)
        ? location.address || coordinatesText(location.latitude, location.longitude) : 'Location unavailable');
      
    } catch (error) {
      console.log('Error loading location:', error);
      const defaultLocation = LocationService.getDefaultLocation();
      setUserLocation({
        latitude: defaultLocation.latitude,
        longitude: defaultLocation.longitude
      });
      setCurrentAddress('Location unavailable');
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const handleLocateMe = async () => {
    try {
      const freshLocation = await LocationService.forceUpdateLocation();
      setUserLocation({
        latitude: freshLocation.latitude,
        longitude: freshLocation.longitude
      });
      setCurrentAddress(markUserPoint(freshLocation)
        ? freshLocation.address || coordinatesText(freshLocation.latitude, freshLocation.longitude) : 'Location unavailable');
      setLocateToken((t) => t + 1);
      setMapZoom(16);
    } catch (error) {
      console.log('Error updating location:', error);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
      },
      onPanResponderGrant: () => {
        animatedHeight.setOffset(lastHeight.current);
        animatedHeight.setValue(0);
      },
      onPanResponderMove: (_, gestureState) => {
        const next = lastHeight.current - gestureState.dy;
        const clamped = Math.min(BOTTOM_SHEET_MAX_HEIGHT, Math.max(BOTTOM_SHEET_MIN_HEIGHT, next));
        animatedHeight.setValue(clamped - lastHeight.current);
      },
      onPanResponderTerminate: () => {
        animatedHeight.flattenOffset();
        Animated.spring(animatedHeight, {
          toValue: lastHeight.current,
          useNativeDriver: false,
          tension: 50,
          friction: 8,
        }).start();
      },
      onPanResponderRelease: (_, gestureState) => {
        animatedHeight.flattenOffset();
        
        let finalHeight = lastHeight.current - gestureState.dy;
        const velocity = -gestureState.vy;

        if (velocity > 0.5) {
          finalHeight = BOTTOM_SHEET_MAX_HEIGHT;
        } else if (velocity < -0.5) {
          finalHeight = BOTTOM_SHEET_MIN_HEIGHT;
        } else {
          const midPoint = (BOTTOM_SHEET_MAX_HEIGHT + BOTTOM_SHEET_MIN_HEIGHT) / 2;
          finalHeight = finalHeight > midPoint ? BOTTOM_SHEET_MAX_HEIGHT : BOTTOM_SHEET_MIN_HEIGHT;
        }

        lastHeight.current = finalHeight;
        setIsExpanded(finalHeight === BOTTOM_SHEET_MAX_HEIGHT);

        Animated.spring(animatedHeight, {
          toValue: finalHeight,
          useNativeDriver: false,
          tension: 50,
          friction: 8,
        }).start();
      },
    })
  ).current;

  const toggleSheet = () => {
    const newHeight = isExpanded ? BOTTOM_SHEET_MIN_HEIGHT : BOTTOM_SHEET_MAX_HEIGHT;
    lastHeight.current = newHeight;
    setIsExpanded(!isExpanded);

    Animated.spring(animatedHeight, {
      toValue: newHeight,
      useNativeDriver: false,
      tension: 50,
      friction: 8,
    }).start();
  };

  const handleSubEmergencySelect = (subTypeId: string) => {
    router.push({
      pathname: '/(offline)/sos-preview',
      params: { 
        type: emergencyTypeId,
        subtype: subTypeId 
      }
    });
  };

  const handleSOS = () => {
    router.push({
      pathname: '/(offline)/sos-preview',
      params: { 
        type: emergencyTypeId
      }
    });
  };

  const handleBack = () => {
    router.back();
  };

  const handleGoHome = () => {
    router.push('/(online)/home');
  };

  const handleGoToServices = () => {
    router.push('/(offline)/services');
  };




  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      {/* Map Container */}
      <View style={styles.mapContainer}>
        <IncidentMap
          fill
          pins={mePins}
          view={{ lat: userLocation.latitude, lng: userLocation.longitude, zoom: mapZoom, token: locateToken }}
        />
        
        {/* Top Floating UI - Header */}
        <View style={styles.topUI}>
          <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
              <TouchableOpacity style={styles.backButton} onPress={handleBack}>
                <MaterialIcons
                  name="arrow-back"
                  size={wp('5%')}
                  color={Colors.textPrimary}
                />
              </TouchableOpacity>
              <View style={styles.headerTitleContainer}>
                <Text style={styles.emergencyTypeLabel}>
                  {emergencyType ? emergencyType.title.toUpperCase() : 'EMERGENCY'}
                </Text>
                <Text style={styles.appName}>Choose an Emergency</Text>
              </View>
            </View>
 
          </View>
        </View>
        
        {/* Map Controls */}
        <View style={styles.mapControls}>
          <TouchableOpacity style={styles.mapControlButton} onPress={handleLocateMe}>
            <MaterialIcons
              name="my-location"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.mapControlButton} 
            onPress={() => setMapZoom(prev => Math.min(19, prev + 1))}
          >
            <MaterialIcons
              name="add"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.mapControlButton} 
            onPress={() => setMapZoom(prev => Math.max(1, prev - 1))}
          >
            <MaterialIcons
              name="remove"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Draggable Bottom Sheet with Emergency Options */}
      <Animated.View
        style={[
          styles.bottomSheet,
          {
            height: animatedHeight,
          },
        ]}
      >
        <View {...panResponder.panHandlers} style={styles.expandButtonContainer}>
          <TouchableOpacity style={styles.expandToggle} onPress={toggleSheet}>
            <MaterialIcons 
              name={isExpanded ? "keyboard-arrow-down" : "keyboard-arrow-up"} 
              size={wp('6%')} 
              color={Colors.neutral[600]} 
            />
          </TouchableOpacity>
        </View>

        <View style={styles.sheetContent}>
          <View {...panResponder.panHandlers} style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Select Specific Emergency</Text>
            <View style={styles.locationRow}>
              <MaterialIcons
                name="location-on"
                size={wp('3.5%')}
                color={Colors.neutral[500]}
              />
              <Text style={styles.locationText}>{currentAddress}</Text>
            </View>
          </View>
          
          {/* Emergency Type Indicator */}
          {emergencyType && (
            <View style={styles.emergencyTypeIndicator}>
              <View style={styles.emergencyTypeRow}>
                <View style={[styles.emergencyTypeIcon, { backgroundColor: emergencyType.lightColor }]}>
                  <MaterialIcons
                    name={emergencyType.icon as any}
                    size={wp('5%')}
                    color={emergencyType.color}
                  />
                </View>
                <View>
                  <Text style={styles.emergencyTypeText}>Current Selection</Text>
                  <Text style={styles.emergencyTypeName}>{emergencyType.title}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleBack}>
                <Text style={styles.changeText}>Change</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Search Bar */}
          <View style={styles.searchSection}>
            <SearchBar
              placeholder={`Search ${emergencyType?.title.toLowerCase() || 'emergency'} specifics...`}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchBar}
            />
          </View>

          {/* Emergency Options Scroll */}
          <ScrollView 
            style={styles.emergencyScrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.emergencyScrollContent}
          >
            {/* Modern List Cards */}
            {filteredSubEmergencies.length > 0 ? (
              <View style={styles.listContainer}>
                {filteredSubEmergencies.map((sub, index) => (
                  <TouchableOpacity
                    key={sub.id}
                    style={[
                      styles.emergencyListItem,
                      { 
                        transform: [{ scale: isPressingCard === sub.id ? 0.98 : 1 }],
                        opacity: isPressingCard === sub.id ? 0.9 : 1
                      }
                    ]}
                    onPressIn={() => setIsPressingCard(sub.id)}
                    onPressOut={() => setIsPressingCard(null)}
                    onPress={() => handleSubEmergencySelect(sub.id)}
                    activeOpacity={0.9}
                  >
                    <ImageBackground
                      source={{ uri: getRandomImage(emergencyTypeId, index) }}
                      style={styles.listItemBackground}
                      imageStyle={styles.listItemBackgroundImage}
                      blurRadius={1}
                    >
                      <View style={styles.listItemOverlay} />
                      
                      <View style={styles.listItemContent}>
                        {/* Icon Badge */}
                        <View style={[
                          styles.listItemIconContainer,
                          { backgroundColor: sub.lightColor + 'CC' }
                        ]}>
                          <MaterialIcons
                            name={sub.icon as any}
                            size={wp('5%')}
                            color={sub.color}
                          />
                        </View>
                        
                        {/* Text Content */}
                        <View style={styles.listItemTextContainer}>
                          <Text style={styles.listItemTitle}>{sub.title}</Text>
                          
                          {/* Tags/Chips */}
                          <View style={styles.tagsContainer}>
                            <View style={styles.categoryTag}>
                              <Text style={styles.categoryTagText}>
                                {emergencyType?.title}
                              </Text>
                            </View>
                          </View>
                        </View>
                        
                        {/* Action Arrow */}
                        <View style={styles.listItemAction}>
                          <MaterialIcons
                            name="arrow-forward-ios"
                            size={wp('4%')}
                            color={Colors.neutral[300]}
                          />
                        </View>
                      </View>
                    </ImageBackground>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.noResultsContainer}>
                <MaterialIcons
                  name="search-off"
                  size={wp('8%')}
                  color={Colors.neutral[400]}
                  style={styles.noResultsIcon}
                />
                <Text style={styles.noResultsText}>No results found</Text>
                <Text style={styles.noResultsSubtext}>
                  Try searching for something else in {emergencyType?.title.toLowerCase() || 'emergency'} category
                </Text>
                {searchQuery.length > 0 && (
                  <TouchableOpacity 
                    style={styles.clearSearchButton}
                    onPress={() => setSearchQuery('')}
                  >
                    <Text style={styles.clearSearchText}>Clear Search</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* Quick Action Cards */}
            <View style={styles.quickActionsContainer}>
              <TouchableOpacity
                style={styles.quickActionCard}
                onPress={handleSOS}
                activeOpacity={0.9}
              >
                <View style={[styles.quickActionIcon, { backgroundColor: Colors.accentRed + '20' }]}>
                  <MaterialIcons
                    name="emergency"
                    size={wp('6%')}
                    color={Colors.accentRed}
                  />
                </View>
                <View style={styles.quickActionText}>
                  <Text style={styles.quickActionTitle}>General Emergency</Text>
                  <Text style={styles.quickActionSubtitle}>
                    Send immediate help request
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>

        {/* Bottom Navigation */}
        <View style={styles.bottomNav}>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={handleGoHome}
          >
            <MaterialIcons
              name="home"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={handleGoToServices}
          >
            <MaterialIcons
              name="phone"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Services</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="history"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Activity</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="person"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Profile</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: Colors.backgroundLight 
  },
  mapContainer: { 
    flex: 1, 
    position: 'relative' 
  },
  topUI: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? hp('6%') : hp('4%'),
    left: 0,
    right: 0,
    paddingHorizontal: wp('4%'),
    zIndex: 10,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceLight + 'CC',
    borderRadius: wp('3%'),
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('1%'),
    ...Platform.select({ web: { backdropFilter: 'blur(10px)' } }),
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('3%'),
    flex: 1,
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
  headerTitleContainer: {
    flex: 1,
  },
  emergencyTypeLabel: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  appName: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_800ExtraBold',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    lineHeight: wp('4.5%'),
  },
  quickSOSContainer: {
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
  quickSOSText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.accentRed,
  },
  mapControls: {
    position: 'absolute',
    right: wp('4%'),
    top: '50%',
    transform: [{ translateY: -hp('12%') }],
    zIndex: 10,
    gap: wp('2%'),
  },
  mapControlButton: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surfaceLight,
    borderTopLeftRadius: wp('6%'),
    borderTopRightRadius: wp('6%'),
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    zIndex: 10,
  },
  expandButtonContainer: {
    position: 'absolute',
    top: -wp('5%'),
    left: '50%',
    transform: [{ translateX: -wp('5%') }],
    zIndex: 10,
  },
  expandToggle: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  sheetContent: {
    flex: 1,
  },
  sheetHeader: {
    paddingHorizontal: wp('6%'),
    paddingTop: hp('2%'),
    paddingBottom: hp('1%'),
  },
  sheetTitle: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('1%'),
    marginBottom: hp('1.5%'),
  },
  locationText: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  emergencyTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.5%'),
    marginHorizontal: wp('4%'),
    marginBottom: hp('2%'),
    backgroundColor: Colors.neutral[50],
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  emergencyTypeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('3%'),
  },
  emergencyTypeIcon: {
    width: wp('8%'),
    height: wp('8%'),
    borderRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyTypeText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[500],
    marginBottom: hp('0.3%'),
  },
  emergencyTypeName: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  changeText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.accentRed,
  },
  searchSection: {
    paddingHorizontal: wp('6%'),
    marginBottom: hp('2%'),
  },
  searchBar: {
    marginBottom: hp('1%'),
  },
  emergencyScrollView: {
    flex: 1,
  },
  emergencyScrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('15%'),
  },
  listContainer: {
    marginBottom: hp('3%'),
  },
  emergencyListItem: {
    height: hp('12%'),
    marginBottom: hp('1.5%'),
    borderRadius: wp('4%'),
    overflow: 'hidden',
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  listItemBackground: {
    flex: 1,
  },
  listItemBackgroundImage: {
    opacity: 0.15,
  },
  listItemOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  listItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1%'),
  },
  listItemIconContainer: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('3%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp('4%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  listItemTextContainer: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.8%'),
  },
  tagsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('2%'),
  },
  criticalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accentRed,
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.3%'),
    borderRadius: wp('1%'),
    gap: wp('1%'),
  },
  criticalTagText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  categoryTag: {
    backgroundColor: Colors.neutral[100],
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.3%'),
    borderRadius: wp('1%'),
  },
  categoryTagText: {
    fontSize: wp('2.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
  },
  listItemAction: {
    marginLeft: wp('2%'),
  },
  noResultsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp('5%'),
    paddingHorizontal: wp('10%'),
  },
  noResultsIcon: {
    marginBottom: hp('2%'),
    opacity: 0.5,
  },
  noResultsText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
    marginBottom: hp('1%'),
    textAlign: 'center',
  },
  noResultsSubtext: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    textAlign: 'center',
    marginBottom: hp('3%'),
  },
  clearSearchButton: {
    backgroundColor: Colors.neutral[100],
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1%'),
    borderRadius: wp('2%'),
  },
  clearSearchText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
  },
  quickActionsContainer: {
    marginTop: hp('2%'),
  },
  quickActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  quickActionIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp('3%'),
  },
  quickActionText: {
    flex: 1,
  },
  quickActionTitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  quickActionSubtitle: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  bottomNav: {
    flexDirection: 'row',
    height: hp('8%'),
    backgroundColor: Colors.surfaceLight,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
    paddingHorizontal: wp('2%'),
    alignItems: 'center',
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  navText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
    marginTop: hp('0.3%'),
  },
});

export default OnlineSubEmergencyScreen;