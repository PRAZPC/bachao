import React, { useState, useEffect } from 'react';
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
  Image,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import * as Location from 'expo-location';
import { Colors } from '../app/config/colors';
import Constants from 'expo-constants';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface StaticMapProps {
  latitude: number;
  longitude: number;
  zoom: number;
  width: number;
  height: number;
  accessToken: string;
}

const StaticMap: React.FC<StaticMapProps> = ({ latitude, longitude, zoom, width, height, accessToken }) => {
  const url = `https://api.mapbox.com/styles/v1/mapbox/streets-v11/static/${longitude},${latitude},${zoom}/${width}x${height}?access_token=${accessToken}`;
  return <Image source={{ uri: url }} style={{ width, height }} />;
};

const OnlineHomeScreen = () => {
  const router = useRouter();
  
  const [userLocation, setUserLocation] = useState<{latitude: number, longitude: number} | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [useStaticMap, setUseStaticMap] = useState(false);

  useEffect(() => {
    requestLocation();
  }, []);

  const requestLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.log('Location permission denied');
        // Default to Kathmandu
        setUserLocation({ latitude: 27.7172, longitude: 85.3242 });
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      const { latitude, longitude } = location.coords;
      setUserLocation({ latitude, longitude });
    } catch (error) {
      console.log('Location error:', error);
      setUserLocation({ latitude: 27.7172, longitude: 85.3242 });
    }
  };

  const handleEmergencySelect = (typeId: string) => {
    router.push(`/(offline)/emergency-type`);
  };

  const handleSOS = () => {
    router.push('/(offline)/sos-preview');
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

  const getMapboxToken = () => {
    return Constants.expoConfig?.extra?.mapboxAccessToken || process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;
  };

  const toggleMapType = () => {
    setUseStaticMap(!useStaticMap);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      {/* Map Container */}
      <View style={styles.mapContainer}>
        {userLocation && getMapboxToken() ? (
          <>
            {/* Static Map (Always works) */}
            <StaticMap
              latitude={userLocation.latitude}
              longitude={userLocation.longitude}
              zoom={14}
              width={SCREEN_WIDTH}
              height={SCREEN_HEIGHT * 0.6}
              accessToken={getMapboxToken()!}
            />
            
            {/* User Location Pin */}
            <View style={styles.userPinContainer}>
              <View style={styles.pulsingCircle} />
              <View style={styles.locationPin}>
                <MaterialIcons
                  name="location-on"
                  size={wp('6%')}
                  color={Colors.accentRed}
                />
              </View>
            </View>
          </>
        ) : (
          // Fallback when no location/token
          <View style={styles.mapFallback}>
            <Text style={styles.fallbackText}>
              Map Loading...
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={requestLocation}>
              <Text style={styles.retryText}>Retry Location</Text>
            </TouchableOpacity>
          </View>
        )}
        
        {/* Map Overlay Gradient */}
        <View style={styles.mapOverlay} />
        
        {/* Top Floating UI */}
        <View style={styles.topUI}>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>Online Mode - GPS Active</Text>
          </View>
          
          <View style={styles.searchContainer}>
            <MaterialIcons
              name="search"
              size={wp('4.5%')}
              color={Colors.neutral[500]}
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="What's the emergency?"
              placeholderTextColor={Colors.neutral[500]}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <TouchableOpacity style={styles.micButton}>
              <MaterialIcons
                name="mic"
                size={wp('4.5%')}
                color={Colors.neutral[600]}
              />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Map Controls */}
        <View style={styles.mapControls}>
          <TouchableOpacity style={styles.mapControlButton} onPress={requestLocation}>
            <MaterialIcons
              name="my-location"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.mapControlButton} onPress={toggleMapType}>
            <MaterialIcons
              name="layers"
              size={wp('5%')}
              color={Colors.textPrimary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Sheet */}
      <View style={styles.bottomSheet}>
        <View style={styles.sheetHandle} />
        
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Where do you need help?</Text>
          <View style={styles.locationRow}>
            <MaterialIcons
              name="location-on"
              size={wp('3.5%')}
              color={Colors.neutral[500]}
            />
            <Text style={styles.locationText}>Near Thamel, Kathmandu</Text>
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

      {/* SOS Floating Button */}
      <TouchableOpacity style={styles.sosButton} onPress={handleSOS}>
        <View style={styles.sosButtonInner}>
          <MaterialIcons
            name="sos"
            size={wp('7%')}
            color={Colors.white}
          />
        </View>
      </TouchableOpacity>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        <TouchableOpacity style={styles.navItem}>
          <MaterialIcons name="home" size={wp('6%')} color={Colors.textPrimary} />
          <Text style={styles.navTextActive}>Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem}>
          <MaterialIcons name="history" size={wp('6%')} color={Colors.neutral[400]} />
          <Text style={styles.navText}>Activity</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.navItem}>
          <MaterialIcons name="person" size={wp('6%')} color={Colors.neutral[400]} />
          <Text style={styles.navText}>Profile</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.backgroundLight },
  mapContainer: { flex: 1, position: 'relative' },
  userPinContainer: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -wp('3%') }, { translateY: -wp('6%') }],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulsingCircle: {
    position: 'absolute',
    width: wp('16%'),
    height: wp('16%'),
    borderRadius: wp('8%'),
    backgroundColor: Colors.accentRed,
    opacity: 0.2,
  },
  locationPin: {
    width: wp('6%'),
    height: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapFallback: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[700],
    marginBottom: hp('2%'),
  },
  retryButton: {
    backgroundColor: Colors.accentRed,
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1%'),
    borderRadius: wp('2%'),
  },
  retryText: {
    color: Colors.white,
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.5%'),
  },
  mapOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: hp('15%'),
    backgroundColor: 'rgba(0,0,0,0.3)',
    pointerEvents: 'none',
  },
  topUI: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? hp('6%') : hp('4%'),
    left: 0,
    right: 0,
    paddingHorizontal: wp('4%'),
    zIndex: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('0.8%'),
    borderRadius: wp('50%'),
    marginBottom: hp('2%'),
    gap: wp('2%'),
  },
  statusDot: {
    width: wp('1.8%'),
    height: wp('1.8%'),
    borderRadius: wp('0.9%'),
    backgroundColor: '#10B981',
  },
  statusText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
    textTransform: 'uppercase',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    paddingHorizontal: wp('4%'),
    height: hp('6%'),
  },
  searchIcon: { marginRight: wp('2%') },
  searchInput: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
  },
  micButton: {
    backgroundColor: Colors.neutral[100],
    width: wp('8%'),
    height: wp('8%'),
    borderRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: wp('2%'),
  },
  mapControls: {
    position: 'absolute',
    right: wp('4%'),
    top: '50%',
    transform: [{ translateY: -hp('8%') }],
    zIndex: 10,
    gap: wp('3%'),
  },
  mapControlButton: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomSheet: {
    backgroundColor: Colors.surfaceLight,
    borderTopLeftRadius: wp('6%'),
    borderTopRightRadius: wp('6%'),
    paddingBottom: hp('10%'),
  },
  sheetHandle: {
    width: wp('12%'),
    height: hp('0.4%'),
    backgroundColor: Colors.neutral[300],
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('1.5%'),
    marginBottom: hp('1%'),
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
  },
  locationText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  emergencyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: wp('6%'),
    paddingTop: hp('1%'),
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
  sosButton: {
    position: 'absolute',
    right: wp('4%'),
    bottom: hp('18%'),
    zIndex: 30,
  },
  sosButtonInner: {
    width: wp('14%'),
    height: wp('14%'),
    borderRadius: wp('7%'),
    backgroundColor: Colors.accentRed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    height: hp('8%'),
    backgroundColor: Colors.surfaceLight,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
    paddingHorizontal: wp('2%'),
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

export { StaticMap };
export default OnlineHomeScreen;