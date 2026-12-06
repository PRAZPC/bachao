// frontend/app/expo-apps/app/(online)/index.tsx - COMBINED HOME & SUB-EMERGENCY SCREEN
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
  Keyboard,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Image,
  ImageBackground,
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
  SUB_EMERGENCY_TYPES,
  getEmergencyTypeById,
  getSubEmergencyTypes,
  filterEmergencyTypes,
  filterSubEmergencyTypes,
  type EmergencyTypeId,
} from '../data/emergencyData';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { GuardiansService } from '../services/api/guardians.service';
import { OrganizationsService } from '../services/api/organization.service';
import { VolunteersService } from '../services/api/volunteer.service';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const BOTTOM_SHEET_MAX_HEIGHT = hp('75%');
const BOTTOM_SHEET_MIN_HEIGHT = hp('28%');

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

const CombinedHomeScreen = () => {
  const router = useRouter();
  const { isOnline } = useNetworkStatus();
  
  // State for both home and sub-emergency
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
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [selectedEmergencyType, setSelectedEmergencyType] = useState<EmergencyTypeId | null>(null);
  const [isPressingCard, setIsPressingCard] = useState<string | null>(null);
  const [vibrationAnim, setVibrationAnim] = useState(0);
  // The org alerts entry is only for members whose organization may receive alerts.
  const [canOrgAlerts, setCanOrgAlerts] = useState(false);
  useEffect(() => {
    let alive = true;
    OrganizationsService.getAbilities()
      .then((a) => { if (alive && a.can_receive_alerts) setCanOrgAlerts(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // The Members item is only for people who may manage the members of their approved organization.
  const [canManageMembers, setCanManageMembers] = useState(false);
  // The Status item is for anyone who has an organization, at any stage.
  const [hasOrganization, setHasOrganization] = useState(false);
  useEffect(() => {
    let alive = true;
    OrganizationsService.getMine()
      .then((r) => {
        if (alive && r.organization) setHasOrganization(true);
        if (alive && r.organization?.stage === 'approved' && r.organization.can_manage_members) setCanManageMembers(true);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // The Volunteer item is for anyone who has a volunteer application, at any stage.
  const [hasVolunteer, setHasVolunteer] = useState(false);
  useEffect(() => {
    let alive = true;
    VolunteersService.getMine()
      .then((r) => { if (alive && r.volunteer) setHasVolunteer(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  // The Alerts button is only for people who have a guardian profile.
  const [isGuardian, setIsGuardian] = useState(false);
  useEffect(() => {
    let alive = true;
    GuardiansService.getMyProfile()
      .then(() => { if (alive) setIsGuardian(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  
  const animatedHeight = useRef(new Animated.Value(BOTTOM_SHEET_MAX_HEIGHT)).current;
  const lastHeight = useRef(BOTTOM_SHEET_MAX_HEIGHT);
  const searchInputRef = useRef<TextInput>(null);
  const modalSearchInputRef = useRef<TextInput>(null);

  useEffect(() => {
    loadUserLocation();
    loadRecentSearches();
  }, []);

  useEffect(() => {
    if (isOnline) {
      console.log('Online, refreshing location cache');
      loadUserLocation(true);
    }
  }, [isOnline]);

  const loadRecentSearches = () => {
    const savedSearches = ['Police', 'Ambulance', 'Fire', 'Accident'];
    setRecentSearches(savedSearches);
  };

  const saveRecentSearch = (query: string) => {
    if (query.trim() === '') return;
    
    const newSearches = [query, ...recentSearches.filter(s => s.toLowerCase() !== query.toLowerCase())]
      .slice(0, 5);
    setRecentSearches(newSearches);
  };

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

  // Main emergency type selection
  const handleEmergencySelect = (typeId: EmergencyTypeId) => {
    setSelectedEmergencyType(typeId);
    setSearchQuery(''); // Clear search when selecting new emergency type
  };

  // Sub-emergency selection
  const handleSubEmergencySelect = (subTypeId: string) => {
    if (selectedEmergencyType) {
      router.push({
        pathname: '/(offline)/sos-preview',
        params: { 
          type: selectedEmergencyType,
          subtype: subTypeId 
        }
      });
    }
  };

  // Quick SOS
  const handleSOS = () => {
    const emergencyType = selectedEmergencyType || 'medical';
    router.push({
      pathname: '/(offline)/sos-preview',
      params: { 
        type: emergencyType,
        subtype: 'general'
      }
    });
  };

  // Go back to main emergency types
  const handleBackToMain = () => {
    setSelectedEmergencyType(null);
    setSearchQuery('');
  };

  const handleGoToServices = () => {
    router.push('/(offline)/services');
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

  const handleSearchFocus = () => {
    setShowSearchModal(true);
    setTimeout(() => {
      modalSearchInputRef.current?.focus();
    }, 100);
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim().length > 0) {
      saveRecentSearch(searchQuery);
    }
    Keyboard.dismiss();
  };

  const handleRefreshLocation = async () => {
    if (isOnline) {
      await loadUserLocation(true);
    } else {
      console.log('Refresh requires internet connection');
    }
  };

  const handleSearchQueryChange = (text: string) => {
    setSearchQuery(text);
    if (text.trim().length > 0) {
      setIsSearching(true);
    } else {
      setIsSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setIsSearching(false);
  };

  const handleRecentSearchSelect = (query: string) => {
    setSearchQuery(query);
    saveRecentSearch(query);
    setTimeout(() => {
      modalSearchInputRef.current?.focus();
    }, 100);
  };

  const closeSearchModal = () => {
    Keyboard.dismiss();
    setShowSearchModal(false);
    clearSearch();
  };

  // Filter emergency types based on search
  const filteredEmergencyTypes = searchQuery.trim().length > 0 
    ? filterEmergencyTypes(searchQuery)
    : [];

  // Get sub-emergencies for selected type
  const emergencyType = selectedEmergencyType ? getEmergencyTypeById(selectedEmergencyType) : null;
  const subEmergencies = selectedEmergencyType ? getSubEmergencyTypes(selectedEmergencyType) : [];
  const filteredSubEmergencies = selectedEmergencyType ? filterSubEmergencyTypes(selectedEmergencyType, searchQuery) : [];

  // Get all 6 emergency types from emergencyData for normal display
  const emergencyTypes = EMERGENCY_TYPES.slice(0, 6);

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
          <TouchableOpacity 
            style={styles.searchContainer}
            onPress={handleSearchFocus}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name="search"
              size={wp('4.5%')}
              color={Colors.neutral[500]}
              style={styles.searchIcon}
            />
            <Text style={styles.searchPlaceholder}>
              {selectedEmergencyType 
                ? `Search ${emergencyType?.title.toLowerCase() || 'emergency'} specifics...`
                : 'Search emergency services...'
              }
            </Text>
          </TouchableOpacity>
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
            <Text style={styles.sheetTitle}>
              {selectedEmergencyType 
                ? `Select ${emergencyType?.title} Emergency` 
                : 'Where do you need help?'
              }
            </Text>
            <View style={styles.locationRow}>
              <MaterialIcons
                name="location-on"
                size={wp('3.5%')}
                color={Colors.neutral[500]}
              />
              <Text style={styles.locationText}>{currentAddress}</Text>
            </View>
          </View>

          {/* Emergency Type Indicator (when in sub-emergency mode) */}
          {selectedEmergencyType && emergencyType && (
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
                  <Text style={styles.emergencyTypeText}>Emergency Type</Text>
                  <Text style={styles.emergencyTypeName}>{emergencyType.title}</Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleBackToMain}>
                <Text style={styles.changeText}>Change</Text>
              </TouchableOpacity>
            </View>
          )}

          <ScrollView 
            style={styles.emergencyScrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.emergencyScrollContent}
          >
            {/* Main Emergency Types Grid */}
            {!selectedEmergencyType && (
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

            {/* Sub-Emergency Types List */}
            {selectedEmergencyType && (
              <>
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
                          source={{ uri: getRandomImage(selectedEmergencyType, index) }}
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
                ) : searchQuery.length > 0 ? (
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
                    <TouchableOpacity 
                      style={styles.clearSearchButton}
                      onPress={() => setSearchQuery('')}
                    >
                      <Text style={styles.clearSearchText}>Clear Search</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.listContainer}>
                    {subEmergencies.map((sub, index) => (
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
                          source={{ uri: getRandomImage(selectedEmergencyType, index) }}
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
                )}
              </>
            )}
          </ScrollView>
        </View>

        {/* Bottom Navigation */}
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons name="home" size={wp('6%')} color={Colors.textPrimary} />
            <Text style={styles.navTextActive}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={handleGoToServices}
          >
            <MaterialIcons name="phone" size={wp('6%')} color={Colors.neutral[400]} />
            <Text style={styles.navText}>Services</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons name="history" size={wp('6%')} color={Colors.neutral[400]} />
            <Text style={styles.navText}>Activity</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.navItem}
            onPress={() => router.push('/(online)/profile')}
            activeOpacity={0.7}
          >
            <MaterialIcons name="person" size={wp('6%')} color={Colors.neutral[400]} />
            <Text style={styles.navText}>Profile</Text>
          </TouchableOpacity>
          {hasOrganization && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push('/(online)/organization-status' as any)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="assignment" size={wp('6%')} color={Colors.neutral[400]} />
              <Text style={styles.navText}>Status</Text>
            </TouchableOpacity>
          )}
          {hasVolunteer && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push('/(online)/volunteer-status' as any)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="assignment-ind" size={wp('6%')} color={Colors.neutral[400]} />
              <Text style={styles.navText}>Volunteer</Text>
            </TouchableOpacity>
          )}
          {canOrgAlerts && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push('/(online)/organization-alerts' as any)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="local-hospital" size={wp('6%')} color={Colors.neutral[400]} />
              <Text style={styles.navText}>Org alerts</Text>
            </TouchableOpacity>
          )}
          {canManageMembers && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push('/(online)/organization-members' as any)}
              activeOpacity={0.7}
            >
              <MaterialIcons name="groups" size={wp('6%')} color={Colors.neutral[400]} />
              <Text style={styles.navText}>Members</Text>
            </TouchableOpacity>
          )}
          {isGuardian && (
            <TouchableOpacity
              style={styles.navItem}
              onPress={() => router.push('/(online)/guardian-incidents')}
              activeOpacity={0.7}
            >
              <MaterialIcons name="shield" size={wp('6%')} color={Colors.neutral[400]} />
              <Text style={styles.navText}>Alerts</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>

      {/* Search Modal */}
      <Modal
        visible={showSearchModal}
        animationType="slide"
        transparent={false}
        statusBarTranslucent={false}
      >
        <SafeAreaView style={styles.fullScreenModal}>
          <KeyboardAvoidingView
            style={styles.fullScreenModal}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Search Header */}
            <View style={styles.searchModalHeader}>
              <View style={styles.searchModalInputContainer}>
                <MaterialIcons
                  name="search"
                  size={wp('5%')}
                  color={Colors.primary}
                  style={styles.modalSearchIcon}
                />
                <TextInput
                  ref={modalSearchInputRef}
                  style={styles.searchModalInput}
                  placeholder={selectedEmergencyType 
                    ? `Search ${emergencyType?.title.toLowerCase() || 'emergency'} specifics...`
                    : 'Search emergency services...'
                  }
                  placeholderTextColor={Colors.neutral[400]}
                  value={searchQuery}
                  onChangeText={handleSearchQueryChange}
                  onSubmitEditing={handleSearchSubmit}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={clearSearch}>
                    <MaterialIcons
                      name="close"
                      size={wp('5%')}
                      color={Colors.neutral[500]}
                    />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity 
                style={styles.cancelButton}
                onPress={closeSearchModal}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.searchResultsContainer}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {searchQuery.length === 0 ? (
                <>
                  {/* Recent Searches */}
                  {recentSearches.length > 0 && (
                    <View style={styles.searchSection}>
                      <Text style={styles.searchSectionTitle}>Recent Searches</Text>
                      {recentSearches.map((search, index) => (
                        <TouchableOpacity
                          key={index}
                          style={styles.recentSearchItem}
                          onPress={() => handleRecentSearchSelect(search)}
                        >
                          <MaterialIcons
                            name="history"
                            size={wp('4.5%')}
                            color={Colors.neutral[500]}
                          />
                          <Text style={styles.recentSearchText}>{search}</Text>
                          <MaterialIcons
                            name="north-east"
                            size={wp('4%')}
                            color={Colors.neutral[400]}
                            style={styles.recentSearchArrow}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {/* Popular Searches */}
                  <View style={styles.searchSection}>
                    <Text style={styles.searchSectionTitle}>Popular Emergency Searches</Text>
                    <View style={styles.popularSearchGrid}>
                      {['Police', 'Ambulance', 'Fire', 'Accident', 'Heart Attack', 'Burn'].map((item, index) => (
                        <TouchableOpacity
                          key={index}
                          style={styles.popularSearchChip}
                          onPress={() => handleRecentSearchSelect(item)}
                        >
                          <Text style={styles.popularSearchText}>{item}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* All Emergency Services */}
                  <View style={styles.searchSection}>
                    <Text style={styles.searchSectionTitle}>All Emergency Services</Text>
                    <View style={styles.allServicesGrid}>
                      {EMERGENCY_TYPES.map((type) => (
                        <TouchableOpacity
                          key={type.id}
                          style={styles.serviceCard}
                          onPress={() => {
                            closeSearchModal();
                            handleEmergencySelect(type.id);
                          }}
                        >
                          <View style={[styles.serviceIcon, { backgroundColor: type.lightColor }]}>
                            <MaterialIcons
                              name={type.icon as any}
                              size={wp('5%')}
                              color={type.color}
                            />
                          </View>
                          <Text style={styles.serviceText}>{type.title}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </>
              ) : (
                <>
                  {/* Search Results */}
                  <View style={styles.searchResultsSection}>
                    <Text style={styles.searchResultsCount}>
                      {selectedEmergencyType 
                        ? filteredSubEmergencies.length 
                        : filteredEmergencyTypes.length
                      } result{(selectedEmergencyType ? filteredSubEmergencies.length : filteredEmergencyTypes.length) !== 1 ? 's' : ''} found
                    </Text>
                    
                    {selectedEmergencyType ? (
                      // Sub-emergency search results
                      filteredSubEmergencies.length > 0 ? (
                        <View style={styles.searchResultsList}>
                          {filteredSubEmergencies.map((sub) => (
                            <TouchableOpacity
                              key={sub.id}
                              style={styles.searchResultItem}
                              onPress={() => {
                                closeSearchModal();
                                handleSubEmergencySelect(sub.id);
                              }}
                            >
                              <View style={[styles.searchResultIcon, { backgroundColor: sub.lightColor }]}>
                                <MaterialIcons
                                  name={sub.icon as any}
                                  size={wp('5%')}
                                  color={sub.color}
                                />
                              </View>
                              <View style={styles.searchResultTextContainer}>
                                <Text style={styles.searchResultTitle}>{sub.title}</Text>
                                <Text style={styles.searchResultSubtitle}>{emergencyType?.title}</Text>
                              </View>
                              <MaterialIcons
                                name="chevron-right"
                                size={wp('5%')}
                                color={Colors.neutral[400]}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : (
                        <View style={styles.noResultsContainer}>
                          <MaterialIcons
                            name="search-off"
                            size={wp('15%')}
                            color={Colors.neutral[300]}
                            style={styles.noResultsIcon}
                          />
                          <Text style={styles.noResultsTitle}>No results found</Text>
                          <Text style={styles.noResultsText}>
                            Try searching for something else in {emergencyType?.title.toLowerCase() || 'emergency'} category
                          </Text>
                        </View>
                      )
                    ) : (
                      // Main emergency type search results
                      filteredEmergencyTypes.length > 0 ? (
                        <View style={styles.searchResultsList}>
                          {filteredEmergencyTypes.map((type) => (
                            <TouchableOpacity
                              key={type.id}
                              style={styles.searchResultItem}
                              onPress={() => {
                                closeSearchModal();
                                handleEmergencySelect(type.id);
                              }}
                            >
                              <View style={[styles.searchResultIcon, { backgroundColor: type.lightColor }]}>
                                <MaterialIcons
                                  name={type.icon as any}
                                  size={wp('5%')}
                                  color={type.color}
                                />
                              </View>
                              <View style={styles.searchResultTextContainer}>
                                <Text style={styles.searchResultTitle}>{type.title}</Text>
                                <Text style={styles.searchResultSubtitle}>{type.subtitle}</Text>
                              </View>
                              <MaterialIcons
                                name="chevron-right"
                                size={wp('5%')}
                                color={Colors.neutral[400]}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      ) : (
                        <View style={styles.noResultsContainer}>
                          <MaterialIcons
                            name="search-off"
                            size={wp('15%')}
                            color={Colors.neutral[300]}
                            style={styles.noResultsIcon}
                          />
                          <Text style={styles.noResultsTitle}>No results found</Text>
                          <Text style={styles.noResultsText}>
                            Try searching for "police", "ambulance", "fire", etc.
                          </Text>
                        </View>
                      )
                    )}
                  </View>
                </>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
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
  searchPlaceholder: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.neutral[500],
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
  quickSOSButton: {
    backgroundColor: Colors.accentRed,
    marginHorizontal: wp('6%'),
    marginBottom: hp('2%'),
    borderRadius: wp('4%'),
    padding: wp('4%'),
    shadowColor: Colors.accentRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  quickSOSButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickSOSButtonText: {
    flex: 1,
    marginLeft: wp('3%'),
  },
  quickSOSTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    marginBottom: hp('0.3%'),
  },
  quickSOSSubtitle: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.white,
    opacity: 0.9,
  },
  emergencyScrollView: {
    flex: 1,
  },
  emergencyScrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('15%'),
  },
  sectionTitle: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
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
    textAlign: 'center',
  },
  emergencySubtitle: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    textAlign: 'center',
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
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 1,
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
    height: '80%',
  },
  listItemIconContainer: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('3%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp('4%'),
    // shadowColor: Colors.black,
    // shadowOffset: { width: 0, height: 1 },
    // shadowOpacity: 0.1,
    // shadowRadius: 1,
    // elevation: 2,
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
  noResultsTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[700],
    marginBottom: hp('1%'),
    textAlign: 'center',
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
  // Modal Styles
  fullScreenModal: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
  },
  searchModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('2%'),
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  searchModalInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
    borderRadius: wp('3%'),
    paddingHorizontal: wp('4%'),
    height: hp('6%'),
    marginRight: wp('2%'),
  },
  modalSearchIcon: {
    marginRight: wp('2%'),
  },
  searchModalInput: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
  },
  cancelButton: {
    paddingHorizontal: wp('2%'),
  },
  cancelButtonText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.primary,
  },
  searchResultsContainer: {
    flex: 1,
  },
  searchSection: {
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('2%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  searchSectionTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
    marginBottom: hp('2%'),
  },
  recentSearchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp('1.5%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  recentSearchText: {
    flex: 1,
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.textPrimary,
    marginLeft: wp('3%'),
  },
  recentSearchArrow: {
    marginLeft: wp('2%'),
  },
  popularSearchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp('2%'),
  },
  popularSearchChip: {
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1%'),
    backgroundColor: Colors.backgroundLight,
    borderRadius: wp('2%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    marginBottom: hp('1%'),
  },
  popularSearchText: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.textPrimary,
  },
  allServicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: wp('4%'),
  },
  serviceCard: {
    width: (SCREEN_WIDTH - wp('8%') - wp('8%')) / 3,
    alignItems: 'center',
    marginBottom: hp('2%'),
  },
  serviceIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1%'),
  },
  serviceText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  searchResultsSection: {
    padding: wp('4%'),
  },
  searchResultsCount: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginBottom: hp('2%'),
  },
  searchResultsList: {
    gap: hp('1%'),
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    padding: wp('4%'),
    marginBottom: hp('1%'),
    borderWidth: 1,
    borderColor: Colors.neutral[100],
  },
  searchResultIcon: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp('4%'),
  },
  searchResultTextContainer: {
    flex: 1,
  },
  searchResultTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  searchResultSubtitle: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
});

export default CombinedHomeScreen;