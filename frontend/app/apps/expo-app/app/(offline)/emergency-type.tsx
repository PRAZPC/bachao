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
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { BlurView } from 'expo-blur';
import SearchBar from '../../components/SearchBar';


const { width: SCREEN_WIDTH } = Dimensions.get('window');

const EmergencyTypeScreen = () => {
  const router = useRouter();
  const [vibrationAnim, setVibrationAnim] = useState(0);
  const [isPressingCard, setIsPressingCard] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');




  // Bounce animation for vibration icon
  useEffect(() => {
    const interval = setInterval(() => {
      setVibrationAnim(prev => (prev === 0 ? 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const emergencyTypes = [
    {
      id: 'medical',
      title: 'Medical',
      subtitle: 'Ambulance',
      icon: 'medical-services' as const,
      color: Colors.medical.icon,
      lightColor: Colors.medical.light,
      borderColor: '#FECACA',
    },
    {
      id: 'police',
      title: 'Police',
      subtitle: 'Security',
      icon: 'local-police' as const,
      color: Colors.police.icon,
      lightColor: Colors.police.light,
      borderColor: '#BFDBFE',
    },
    {
      id: 'fire',
      title: 'Fire',
      subtitle: 'Rescue',
      icon: 'local-fire-department' as const,
      color: Colors.fire.icon,
      lightColor: Colors.fire.light,
      borderColor: '#FED7AA',
    },
    {
      id: 'guardian',
      title: 'Guardian',
      subtitle: 'Community',
      icon: 'diversity-3' as const,
      color: Colors.guardian.icon,
      lightColor: Colors.guardian.light,
      borderColor: '#DDD6FE',
    },
    {
      id: 'disaster',
      title: 'Disaster',
      subtitle: 'Flood/Quake',
      icon: 'flood' as const,
      color: Colors.disaster.icon,
      lightColor: Colors.disaster.light,
      borderColor: '#FDE68A',
    },
    {
      id: 'safety',
      title: 'Safety',
      subtitle: 'Harassment',
      icon: 'shield' as const,
      color: Colors.safety.icon,
      lightColor: Colors.safety.light,
      borderColor: '#FBCFE8',
    },
  ];

  const handleEmergencySelect = (typeId: string) => {
    router.push(`/(offline)/sub-emergency`);
  };

  // Filter emergency types based on search
const filteredEmergencyTypes = emergencyTypes.filter(type =>
  type.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
  type.subtitle.toLowerCase().includes(searchQuery.toLowerCase())
);

  const handleSOS = () => {
    router.push('/(offline)/sos-preview');
  };

  const handleEditLocation = () => {
    // Handle location edit
  };

  // Calculate card dimensions - 2 cards per row with 12px gap
  const CARD_CONTAINER_WIDTH = SCREEN_WIDTH - wp('6%') * 2; // 24px total padding
  const CARD_WIDTH = (CARD_CONTAINER_WIDTH - wp('3%')) / 2; // 12px gap
  const CARD_HEIGHT = CARD_WIDTH; // Square cards

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="rgba(242, 242, 247, 0.8)" />
      
      {/* Header with blur effect */}
      {Platform.OS === 'ios' ? (
        <BlurView intensity={80} tint="light" style={styles.header}>
          <View style={styles.headerContent}>
            <View>
              <Text style={styles.appName}>Bachau<Text style={styles.appNameDot}>.</Text></Text>
              <View style={styles.offlineIndicator}>
                <View style={[styles.offlineDot, { transform: [{ scale: vibrationAnim === 0 ? 1 : 1.2 }] }]} />
                <Text style={styles.offlineText}>Offline Mode</Text>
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
              <Text style={styles.appName}>Bachau<Text style={styles.appNameDot}>.</Text></Text>
              <View style={styles.offlineIndicator}>
                <View style={[styles.offlineDot, { transform: [{ scale: vibrationAnim === 0 ? 1 : 1.2 }] }]} />
                <Text style={styles.offlineText}>Offline Mode</Text>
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
              <View>
                <Text style={styles.locationLabel}>Current Location</Text>
                <View style={styles.locationRow}>
                  <MaterialIcons
                    name="location-on"
                    size={wp('3.5%')}
                    color={Colors.accentRed}
                  />
                  <Text style={styles.locationText}>Thamel, Kathmandu</Text>
                </View>
              </View>
              <TouchableOpacity 
                style={styles.editLocationButton} 
                onPress={handleEditLocation}
                activeOpacity={0.8}
              >
                <View style={styles.editButtonInner}>
                  <MaterialIcons
                    name="edit"
                    size={wp('5%')}
                    color={Colors.white}
                  />
                </View>
              </TouchableOpacity>
            </View>
          </ImageBackground>
        </View>

      


        {/* Emergency Types */}
        <View style={styles.searchSection}>
  <Text style={styles.sectionTitle}>Select Emergency</Text>
  <SearchBar
    placeholder="Search emergency types..."
    value={searchQuery}
    onChangeText={setSearchQuery}
    style={styles.searchBar}
  />
</View>
        
        <View style={[styles.gridContainer, { width: CARD_CONTAINER_WIDTH }]}>
          {emergencyTypes.map((type) => (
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

      {/* Bottom Navigation & SOS Slider */}
      <View style={styles.bottomContainer}>

        {/* Bottom Navigation */}
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="home"
              size={wp('6%')}
              color={Colors.textPrimary}
            />
            <Text style={styles.navTextActive}>Home</Text>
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
        
        {/* Safe area bottom */}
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
    backgroundColor: Colors.backgroundLight + 'CC', // 80% opacity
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
    backgroundColor: '#F59E0B',
  },
  offlineText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[500],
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
  locationCard: {
    height: hp('14%'),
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
  locationLabel: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[300],
    marginBottom: hp('0.5%'),
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('1.5%'),
  },
  locationText: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    letterSpacing: -0.3,
  },
  editLocationButton: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    overflow: 'hidden',
  },
  editButtonInner: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    backdropFilter: 'blur(10px)',
  },
  sectionTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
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
  gradientOverlay: {
    position: 'absolute',
    top: -hp('6%'),
    left: 0,
    right: 0,
    height: hp('6%'),
    backgroundColor: Colors.backgroundLight,
  },
  sosSliderContainer: {
    marginHorizontal: wp('6%'),
    height: hp('8%'),
    borderRadius: wp('50%'),
    marginTop: hp('2%'),
    marginBottom: hp('1%'),
    overflow: 'hidden',
  },
  sosSliderInner: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('50%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 5,
  },
  sosTrack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  sosText: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[400],
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginRight: wp('1%'),
  },
  chevronContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevronMiddle: {
    marginLeft: -wp('0.8%'),
    opacity: 0.6,
  },
  chevronLast: {
    marginLeft: -wp('0.8%'),
    opacity: 0.3,
  },
  sosButton: {
    position: 'absolute',
    left: wp('1.2%'),
    top: wp('1.2%'),
    bottom: wp('1.2%'),
    aspectRatio: 1,
    borderRadius: wp('50%'),
    overflow: 'hidden',
  },
  sosButtonInner: {
    flex: 1,
    backgroundColor: Colors.accentRed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sosButtonGlow: {
    position: 'absolute',
    left: wp('1.2%'),
    top: wp('1.2%'),
    bottom: wp('1.2%'),
    aspectRatio: 1,
    borderRadius: wp('50%'),
    backgroundColor: Colors.accentRed,
    opacity: 0.3,
    shadowColor: Colors.accentRed,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  sosHint: {
    textAlign: 'center',
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[400],
    marginBottom: hp('1%'),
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
  sectionHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: hp('1.5%'),
},
filterButton: {
  width: wp('9%'),
  height: wp('9%'),
  borderRadius: wp('2.5%'),
  backgroundColor: Colors.surfaceLight,
  borderWidth: 1,
  borderColor: Colors.neutral[200],
  alignItems: 'center',
  justifyContent: 'center',
},
searchBar: {
  marginBottom: hp('2%'),
},
searchSection: {
  marginBottom: hp('2%'),
},
});

export default EmergencyTypeScreen;