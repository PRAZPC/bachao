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

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const BOTTOM_SHEET_MAX_HEIGHT = hp('75%');
const BOTTOM_SHEET_MIN_HEIGHT = hp('28%');

const OnlineHomeScreen = () => {
  const router = useRouter();
  
  const [userLocation, setUserLocation] = useState<{latitude: number, longitude: number}>({
    latitude: 27.7172, // Kathmandu default
    longitude: 85.3242
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [isExpanded, setIsExpanded] = useState(true);
  const [mapZoom, setMapZoom] = useState(14);
  const [currentAddress, setCurrentAddress] = useState('Kathmandu, Nepal');
  const [tileLayer, setTileLayer] = useState<'osm' | 'cartodb' | 'cyclosm' | 'hot' | 'wikimedia'>('cartodb');
  
  const animatedHeight = useRef(new Animated.Value(BOTTOM_SHEET_MAX_HEIGHT)).current;
  const lastHeight = useRef(BOTTOM_SHEET_MAX_HEIGHT);

  useEffect(() => {
    loadUserLocation();
  }, []);

  const loadUserLocation = async () => {
    try {
      const location = await LocationService.getCurrentLocation();
      setUserLocation({
        latitude: location.latitude,
        longitude: location.longitude
      });
      setCurrentAddress(location.address || 'Your Location');
    } catch (error) {
      console.log('Error loading location:', error);
      // Keep default Kathmandu location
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

  const handleEmergencySelect = (typeId: string) => {
    router.push(`/(offline)/emergency-type?type=${typeId}`);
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

  const emergencyTypes = [
    {
      id: 'medical',
      title: 'Medical',
      subtitle: 'Ambulance',
      icon: 'medical-services' as const,
      color: Colors.medical.icon,
      bgColor: Colors.medical.light,
    },
    {
      id: 'police',
      title: 'Police',
      subtitle: 'Security',
      icon: 'local-police' as const,
      color: Colors.police.icon,
      bgColor: Colors.police.light,
    },
    {
      id: 'fire',
      title: 'Fire',
      subtitle: 'Rescue',
      icon: 'local-fire-department' as const,
      color: Colors.fire.icon,
      bgColor: Colors.fire.light,
    },
    {
      id: 'guardian',
      title: 'Guardian',
      subtitle: 'Community',
      icon: 'diversity-3' as const,
      color: Colors.guardian.icon,
      bgColor: Colors.guardian.light,
    },
  ];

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
        />
        
        {/* Top Floating UI - Search Bar */}
        <View style={styles.topUI}>
          <View style={styles.searchContainer}>
            <MaterialIcons
              name="search"
              size={wp('4.5%')}
              color={Colors.neutral[500]}
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Search location or emergency..."
              placeholderTextColor={Colors.neutral[500]}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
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
          
          <View style={styles.emergencyGrid}>
            {emergencyTypes.map((type) => (
              <TouchableOpacity
                key={type.id}
                style={styles.emergencyCard}
                onPress={() => handleEmergencySelect(type.id)}
                activeOpacity={0.9}
              >
                <View style={[styles.emergencyIcon, { backgroundColor: type.bgColor }]}>
                  <MaterialIcons
                    name={type.icon}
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
    transform: [{ translateY: -hp('8%') }],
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
    paddingTop: hp('1.5%'),
  },
  sheetHeader: {
    paddingHorizontal: wp('6%'),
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
    marginBottom: hp('0.5%'),
  },
  locationText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  tileLayerText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[400],
    fontStyle: 'italic',
  },
  emergencyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: wp('6%'),
    paddingTop: hp('1%'),
    paddingBottom: hp('2%'),
    gap: wp('4%'),
  },
  emergencyCard: {
    width: (SCREEN_WIDTH - wp('12%') - wp('4%')) / 2,
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
    borderRadius: wp('5%'),
    paddingVertical: hp('2%'),
    marginBottom: hp('2%'),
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