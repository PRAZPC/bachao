// frontend/app/expo-apps/app/(offline)/sub-emergency.tsx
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
import { 
  EMERGENCY_TYPES, 
  SUB_EMERGENCY_TYPES, 
  getEmergencyTypeById,
  getSubEmergencyTypes,
  filterSubEmergencyTypes,
  type EmergencyTypeId 
} from '../data/emergencyData';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const SubEmergencyScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emergencyTypeId = params.type as EmergencyTypeId || 'medical';
  const [vibrationAnim, setVibrationAnim] = useState(0);
  const [isPressingCard, setIsPressingCard] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Get emergency type details from centralized data
  const emergencyType = getEmergencyTypeById(emergencyTypeId);

  // Get all sub-emergencies for this type
  const allSubEmergencies = getSubEmergencyTypes(emergencyTypeId);
  
  // Filter based on search
  const filteredSubEmergencies = filterSubEmergencyTypes(emergencyTypeId, searchQuery);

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
    router.push('/(offline)/sos-preview');
  };

  const handleBack = () => {
    router.back();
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
      <View style={styles.headerLeft}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <MaterialIcons
            name="arrow-back"
            size={wp('5%')}
            color={Colors.textPrimary}
          />
        </TouchableOpacity>
        <View>
          <Text style={styles.emergencyTypeLabel}>
            {emergencyType ? emergencyType.title.toUpperCase() : 'EMERGENCY'}
          </Text>
          <Text style={styles.appName}>Specifics</Text>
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
      <View style={styles.headerLeft}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <MaterialIcons
            name="arrow-back"
            size={wp('5%')}
            color={Colors.textPrimary}
          />
        </TouchableOpacity>
        <View>
          <Text style={styles.emergencyTypeLabel}>
            {emergencyType ? emergencyType.title.toUpperCase() : 'EMERGENCY'}
          </Text>
          <Text style={styles.appName}>Specifics</Text>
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

        {/* Search and Section Header */}
 <View style={styles.searchSection}>
        <SearchBar
          placeholder={`Search ${emergencyType?.title.toLowerCase() || 'emergency'} specifics...`}
          value={searchQuery}
          onChangeText={setSearchQuery}
          style={styles.searchBar}
        />
      </View>
        
        {/* Sub-Emergency Types Grid */}
      {filteredSubEmergencies.length > 0 ? (
        <View style={[styles.gridContainer, { width: CARD_CONTAINER_WIDTH }]}>
          {filteredSubEmergencies.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              style={[
                styles.subEmergencyCard, 
                { 
                  width: CARD_WIDTH,
                  height: CARD_HEIGHT,
                  transform: [{ scale: isPressingCard === sub.id ? 0.98 : 1 }]
                }
              ]}
              onPressIn={() => setIsPressingCard(sub.id)}
              onPressOut={() => setIsPressingCard(null)}
              onPress={() => handleSubEmergencySelect(sub.id)}
              activeOpacity={1}
            >
              <View style={[
                styles.iconCircle, 
                { backgroundColor: sub.lightColor }
              ]}>
                <MaterialIcons
                  name={sub.icon as any}
                  size={wp('5.5%')}
                  color={sub.color}
                />
              </View>
              <View style={styles.emergencyTextContainer}>
                <Text style={styles.emergencyTitle}>{sub.title}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
        ) : (
          <View style={styles.noResultsContainer}>
            <MaterialIcons
              name="search-off"
              size={wp('10%')}
              color={Colors.neutral[400]}
              style={styles.noResultsIcon}
            />
            <Text style={styles.noResultsText}>No results found</Text>
            <Text style={styles.noResultsSubtext}>
              Try searching for something else
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom Navigation & SOS Slider */}
      <View style={styles.bottomContainer}>


        {/* Bottom Navigation */}
        <View style={styles.bottomNav}>
          <TouchableOpacity style={styles.navItem}>
            <MaterialIcons
              name="home"
              size={wp('6%')}
              color={Colors.neutral[400]}
            />
            <Text style={styles.navText}>Home</Text>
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
  emergencyTypeLabel: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  appName: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_800ExtraBold',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    lineHeight: wp('5.5%'),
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
  emergencyTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.5%'),
    borderRadius: wp('3%'),
    marginTop: hp('1%'),
    marginBottom: hp('4%'),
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
    marginBottom: hp('2%'),
  },
  sectionTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1.5%'),
  },
  searchBar: {
    marginBottom: hp('1%'),
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  subEmergencyCard: {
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
    lineHeight: hp('2.5%'),
  },
  noResultsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp('10%'),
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
  },
  noResultsSubtext: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    textAlign: 'center',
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
  backToCategoriesButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: hp('1%'),
  },
  backButtonText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[500],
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
  safeAreaBottom: {
    height: Platform.OS === 'ios' ? hp('2%') : 0,
    backgroundColor: Colors.surfaceLight,
  },
});

export default SubEmergencyScreen;