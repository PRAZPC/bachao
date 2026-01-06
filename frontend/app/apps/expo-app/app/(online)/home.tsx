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
  TextInput,
  Animated,
  PanResponder,
  ScrollView,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import OpenStreetMap from '../../components/OpenStreetMap';
import { LocationService } from '../services/locationService';
import {
  EMERGENCY_TYPES,
  filterEmergencyTypes,
  type EmergencyTypeId,
} from '../data/emergencyData';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const BOTTOM_SHEET_MAX_HEIGHT = hp('75%');
const BOTTOM_SHEET_MIN_HEIGHT = hp('28%');

const OnlineHomeScreen = () => {
  const router = useRouter();
  const { isOnline } = useNetworkStatus();
  
  const [userLocation, setUserLocation] = useState<{latitude: number, longitude: number}>({
    latitude: 27.7172,
    longitude: 85.3242
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [isExpanded, setIsExpanded] = useState(true);
  const [mapZoom, setMapZoom] = useState(14);
  const [currentAddress, setCurrentAddress] = useState('Kathmandu, Nepal');
  const [tileLayer, setTileLayer] = useState<'osm' | 'cartodb' | 'cyclosm' | 'hot' | 'wikimedia'>('cartodb');
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const [lastUpdated, setLastUpdated] = useState('');
  
  const animatedHeight = useRef(new Animated.Value(BOTTOM_SHEET_MAX_HEIGHT)).current;
  const lastHeight = useRef(BOTTOM_SHEET_MAX_HEIGHT);
  const searchInputRef = useRef<TextInput>(null);

  useEffect(() => {
    loadUserLocation();
  }, []);

  useEffect(() => {
    if (isOnline) {
      console.log('Online, refreshing location cache');
      loadUserLocation(true);
    }
  }, [isOnline]);

  const loadUserLocation = async (forceRefresh = false) => {
    try {
      setIsLoadingLocation(true);
      
      let location;
      if (forceRefresh && isOnline) {
        location = await LocationService.forceUpdateLocation();
      } else {
        location = await LocationService.getCurrentLocation();
      }
      
      setUserLocation({
        latitude: location.latitude,
        longitude: location.longitude
      });
      setCurrentAddress(location.address || 'Your Location');
      updateLastUpdatedText(location.timestamp);
      
    } catch (error) {
      console.log('Error loading location:', error);
      const defaultLocation = LocationService.getDefaultLocation();
      setUserLocation({
        latitude: defaultLocation.latitude,
        longitude: defaultLocation.longitude
      });
      setCurrentAddress('Kathmandu, Nepal');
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

  const handleLocateMe = async () => {
    try {
      const freshLocation = await LocationService.forceUpdateLocation();
      setUserLocation({
        latitude: freshLocation.latitude,
        longitude: freshLocation.longitude
      });
      setCurrentAddress(freshLocation.address || 'Location updated');
      setMapZoom(16);
      updateLastUpdatedText(freshLocation.timestamp);
    } catch (error) {
      console.log('Error updating location:', error);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 5;
      },
      onPanResponderGrant: () => {
        animatedHeight.setOffset(lastHeight.current);
        animatedHeight.setValue(0);
      },
      onPanResponderMove: (_, gestureState) => {
        animatedHeight.setValue(-gestureState.dy);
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

  const handleEmergencySelect = (typeId: EmergencyTypeId) => {
    if (isOnline) {
      router.push(`/(offline)/emergency-type`);
    } else {
      router.push(`/(offline)/emergency-type`);
    }
  };

  const handleMapReady = () => {
    console.log('Map is ready');
  };

  const handleMapClick = (data: { latitude: number; longitude: number }) => {
    console.log('Map clicked:', data);
  };

  const toggleTileLayer = () => {
    const layers: Array<'osm' | 'cartodb' | 'cyclosm' | 'hot' | 'wikimedia'> = 
      ['osm', 'cartodb', 'cyclosm', 'hot', 'wikimedia'];
    const currentIndex = layers.indexOf(tileLayer);
    const nextIndex = (currentIndex + 1) % layers.length;
    setTileLayer(layers[nextIndex]);
  };

  const handleSearchSubmit = () => {
    // Implement search functionality here
    console.log('Search query:', searchQuery);
    // You can add logic to search locations or filter emergency types
  };

  const handleRefreshLocation = async () => {
    if (isOnline) {
      await loadUserLocation(true);
    } else {
      console.log('Refresh requires internet connection');
    }
  };

  // Filter emergency types based on search
  const filteredEmergencyTypes = searchQuery 
    ? filterEmergencyTypes(searchQuery)
    : EMERGENCY_TYPES;

  // Get all 6 emergency types from emergencyData
  const emergencyTypes = EMERGENCY_TYPES.slice(0, 6); // Take first 6 types

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      {/* OpenStreetMap Container */}
      <View style={styles.mapContainer}>
        <OpenStreetMap
          latitude={userLocation.latitude}
          longitude={userLocation.longitude}
          zoom={mapZoom}
          showUserLocation={true}
          onMapReady={handleMapReady}
          onMapClick={handleMapClick}
          showZoomControls={false}
        />
        
        {/* Top Floating UI - Search Bar and Status */}
        <View style={styles.topUI}>
          {/* Online/Offline Status Indicator */}
          
          <View style={styles.searchContainer}>
            <MaterialIcons
              name="search"
              size={wp('4.5%')}
              color={Colors.neutral[500]}
              style={styles.searchIcon}
            />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              placeholder="Search location or emergency..."
              placeholderTextColor={Colors.neutral[500]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearchSubmit}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialIcons
                  name="close"
                  size={wp('4.5%')}
                  color={Colors.neutral[500]}
                />
              </TouchableOpacity>
            )}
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
          <TouchableOpacity 
            style={styles.mapControlButton} 
            onPress={toggleTileLayer}
          >
            <MaterialIcons
              name="layers"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
        </View>

      </View>

      {/* Draggable Bottom Sheet */}
      <Animated.View
        style={[
          styles.bottomSheet,
          {
            height: animatedHeight,
          },
        ]}
      >
        <View style={styles.expandButtonContainer}>
          <TouchableOpacity style={styles.expandToggle} onPress={toggleSheet}>
            <MaterialIcons 
              name={isExpanded ? "keyboard-arrow-down" : "keyboard-arrow-up"} 
              size={wp('6%')} 
              color={Colors.neutral[600]} 
            />
          </TouchableOpacity>
        </View>

        <View {...panResponder.panHandlers} style={styles.sheetContent}>
          
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Where do you need help?</Text>
            <View style={styles.locationRow}>
              <MaterialIcons
                name="location-on"
                size={wp('3.5%')}
                color={Colors.neutral[500]}
              />
              <Text style={styles.locationText}>{currentAddress}</Text>
            </View>


          </View>
          
          <ScrollView 
            style={styles.emergencyScrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.emergencyScrollContent}
          >
            {searchQuery ? (
              <>
                <Text style={styles.searchResultsTitle}>
                  Search Results ({filteredEmergencyTypes.length})
                </Text>
                <View style={styles.emergencyGrid}>
                  {filteredEmergencyTypes.map((type) => (
                    <TouchableOpacity
                      key={type.id}
                      style={styles.emergencyCard}
                      onPress={() => handleEmergencySelect(type.id)}
                      activeOpacity={0.9}
                    >
                      <View style={[styles.emergencyIcon, { backgroundColor: type.lightColor }]}>
                        <MaterialIcons
                          name={type.icon as any}
                          size={wp('7%')}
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
              </>
            ) : (
              <>
      
                <View style={styles.emergencyGrid}>
                  {emergencyTypes.map((type) => (
                    <TouchableOpacity
                      key={type.id}
                      style={styles.emergencyCard}
                      onPress={() => handleEmergencySelect(type.id)}
                      activeOpacity={0.9}
                    >
                      <View style={[styles.emergencyIcon, { backgroundColor: type.lightColor }]}>
                        <MaterialIcons
                          name={type.icon as any}
                          size={wp('7%')}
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
                
                {/* Additional Categories if needed */}
                {EMERGENCY_TYPES.length > 6 && (
                  <>
                    <Text style={styles.sectionTitle}>More Services</Text>
                    <View style={styles.emergencyGrid}>
                      {EMERGENCY_TYPES.slice(6).map((type) => (
                        <TouchableOpacity
                          key={type.id}
                          style={styles.emergencyCard}
                          onPress={() => handleEmergencySelect(type.id)}
                          activeOpacity={0.9}
                        >
                          <View style={[styles.emergencyIcon, { backgroundColor: type.lightColor }]}>
                            <MaterialIcons
                              name={type.icon as any}
                              size={wp('7%')}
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
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>

        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons name="home" size={wp('6%')} color={Colors.textPrimary} />
            <Text style={styles.navTextActive}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons name="history" size={wp('6%')} color={Colors.neutral[400]} />
            <Text style={styles.navText}>Activity</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={() => router.push('/profile')}
            activeOpacity={0.7}
          >
            <MaterialIcons name="person" size={wp('6%')} color={Colors.neutral[400]} />
            <Text style={styles.navText}>Profile</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight },
  mapContainer: { flex: 1, position: 'relative' },
  topUI: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? hp('6%') : hp('4%'),
    left: 0,
    right: 0,
    paddingHorizontal: wp('4%'),
    zIndex: 10,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.8%'),
    borderRadius: wp('2%'),
    marginBottom: hp('1%'),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  statusDot: {
    width: wp('2%'),
    height: wp('2%'),
    borderRadius: wp('1%'),
    marginRight: wp('1%'),
  },
  statusText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    paddingHorizontal: wp('4%'),
    height: hp('6%'),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  searchIcon: { marginRight: wp('2%') },
  searchInput: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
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
  locationInfoContainer: {
    position: 'absolute',
    bottom: hp('28%') + hp('2%'),
    left: wp('4%'),
    right: wp('4%'),
    zIndex: 10,
  },
  locationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.5%'),
    borderRadius: wp('3%'),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  locationInfoText: {
    flex: 1,
    marginLeft: wp('3%'),
    marginRight: wp('2%'),
  },
  locationInfoTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
  },
  locationInfoSubtitle: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginTop: hp('0.3%'),
  },
  refreshSpinning: {
    transform: [{ rotate: '360deg' }],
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
    fontSize: wp('6%'),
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
  lastUpdatedText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
  },
  sheetSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
    borderRadius: wp('3%'),
    paddingHorizontal: wp('4%'),
    height: hp('5.5%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  sheetSearchIcon: {
    marginRight: wp('2%'),
  },
  sheetSearchInput: {
    flex: 1,
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.8%'),
    color: Colors.textPrimary,
  },
  emergencyScrollView: {
    flex: 1,
  },
  emergencyScrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('2%'),
  },
  sectionTitle: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('2%'),
  },
  searchResultsTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
    marginBottom: hp('2%'),
  },
  emergencyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: wp('4%'),
    marginBottom: hp('2%'),
  },
  emergencyCard: {
    width: (SCREEN_WIDTH - wp('12%') - wp('4%')) / 2,
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: wp('5%'),
    paddingVertical: hp('2%'),
    marginBottom: hp('2%'),
    borderWidth: 1,
    borderColor: Colors.neutral[100],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  emergencyIcon: {
    width: wp('16%'),
    height: wp('16%'),
    borderRadius: wp('8%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1%'),
  },
  emergencyTextContainer: {
    alignItems: 'center',
  },
  emergencyTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  emergencySubtitle: {
    fontSize: wp('3%'),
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
  navTextActive: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginTop: hp('0.3%'),
  },
});

export default OnlineHomeScreen;