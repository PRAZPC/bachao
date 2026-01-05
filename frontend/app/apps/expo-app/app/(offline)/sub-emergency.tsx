import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';

const SubEmergencyScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emergencyType = params.type as string;
  const [searchQuery, setSearchQuery] = useState('');

  const getEmergencyType = () => {
    switch (emergencyType) {
      case 'medical':
        return {
          title: 'Medical',
          color: Colors.medical.icon,
          bgColor: Colors.medical.light,
          icon: 'medical-services',
        };
      case 'police':
        return {
          title: 'Police',
          color: Colors.police.icon,
          bgColor: Colors.police.light,
          icon: 'local-police',
        };
      case 'fire':
        return {
          title: 'Fire',
          color: Colors.fire.icon,
          bgColor: Colors.fire.light,
          icon: 'local-fire-department',
        };
      case 'personal':
        return {
          title: 'Personal Threat',
          color: Colors.personal.icon,
          bgColor: Colors.personal.light,
          icon: 'shield-person',
        };
      default:
        return {
          title: 'Emergency',
          color: Colors.primary,
          bgColor: Colors.surfaceLight,
          icon: 'warning',
        };
    }
  };

  const emergency = getEmergencyType();

  const subEmergencies = [
    {
      id: 'accident',
      title: 'Vehicle\nAccident',
      icon: 'car-crash',
      color: Colors.medical.icon,
      bgColor: Colors.medical.light,
    },
    {
      id: 'heart',
      title: 'Heart /\nChest',
      icon: 'ecg-heart',
      color: Colors.police.icon,
      bgColor: Colors.police.light,
    },
    {
      id: 'injury',
      title: 'Severe\nInjury',
      icon: 'personal-injury',
      color: Colors.fire.icon,
      bgColor: Colors.fire.light,
    },
    {
      id: 'maternity',
      title: 'Maternity',
      icon: 'pregnant-woman',
      color: Colors.personal.icon,
      bgColor: Colors.personal.light,
    },
    {
      id: 'breathing',
      title: 'Breathing',
      icon: 'air',
      color: Colors.operator.icon,
      bgColor: Colors.operator.light,
    },
    {
      id: 'other',
      title: 'Other',
      icon: 'more-horiz',
      color: Colors.textTertiary,
      bgColor: Colors.surfaceLight,
    },
  ];

  const handleSubEmergencySelect = (subType: string) => {
    router.push(`/(offline)/sos-preview`);
  };

  const handleSOS = () => {
    router.push('/(offline)/sos-preview');
  };

  const handleBack = () => {
    router.back();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLight} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      {/* Header */}
      <View style={styles.header}>
        {/* Offline Mode Indicator */}

        
        {/* Back Button and Title */}
        <View style={styles.titleContainer}>
          <TouchableOpacity style={styles.backButton} onPress={handleBack}>
            <MaterialIcons
              name="arrow-back"
              size={wp('5.5%')}
              color={Colors.textSecondary}
            />
          </TouchableOpacity>
          <View style={styles.titleContent}>
            <Text style={styles.emergencyTypeLabel}>{emergency.title}</Text>
            <Text style={styles.title}>Select Specifics</Text>
          </View>
        </View>
        
        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <MaterialIcons
            name="search"
            size={wp('4.5%')}
            color={Colors.textTertiary}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Search (e.g. chest pain)..."
            placeholderTextColor={Colors.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* Scrollable Content */}
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Sub-Emergency Type Grid */}
        <View style={styles.gridContainer}>
          {subEmergencies.map((sub) => (
            <TouchableOpacity
              key={sub.id}
              style={[
                styles.subEmergencyCard,
                { backgroundColor: sub.bgColor }
              ]}
              onPress={() => handleSubEmergencySelect(sub.id)}
              activeOpacity={0.8}
            >
              <View style={[styles.iconCircle, { backgroundColor: Colors.white }]}>
                <MaterialIcons
                  name={sub.icon as any}
                  size={wp('6%')}
                  color={sub.color}
                />
              </View>
              <Text style={styles.subEmergencyTitle}>
                {sub.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        {/* Slide for SOS */}
        <View style={styles.sosContainer}>
          <View style={styles.sosTrack}>
            <Text style={styles.sosText}>Slide for Immediate SOS</Text>
            <View style={styles.chevronContainer}>
              <MaterialIcons
                name="chevron-right"
                size={wp('3.5%')}
                color={Colors.textTertiary}
              />
              <MaterialIcons
                name="chevron-right"
                size={wp('3.5%')}
                color={Colors.textTertiary}
                style={styles.chevronMiddle}
              />
              <MaterialIcons
                name="chevron-right"
                size={wp('3.5%')}
                color={Colors.textTertiary}
                style={styles.chevronLast}
              />
            </View>
          </View>
          <TouchableOpacity
            style={styles.sosButton}
            onPress={handleSOS}
            activeOpacity={0.9}
          >
            <MaterialIcons
              name="sos"
              size={wp('6%')}
              color={Colors.white}
            />
          </TouchableOpacity>
        </View>

        {/* Back Button */}
        <TouchableOpacity style={styles.backToCategoriesButton} onPress={handleBack}>
          <Text style={styles.backButtonText}>Back to Categories</Text>
        </TouchableOpacity>

        {/* Home Indicator */}
        <View style={styles.homeIndicator} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  statusBarSpacer: {
    height: hp('3%'),
    backgroundColor: Colors.backgroundLight,
  },
  header: {
    paddingHorizontal: wp('5%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLight,
  },
  offlineIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: wp('50%'),
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.6%'),
    marginBottom: hp('2%'),
  },
  offlineText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('2.8%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginLeft: wp('1.2%'),
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('2.5%'),
  },
  backButton: {
    marginRight: wp('2.5%'),
  },
  titleContent: {
    flex: 1,
  },
  emergencyTypeLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('2.8%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: hp('0.5%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('6.5%'),
    color: Colors.textPrimary,
    lineHeight: hp('4%'),
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    paddingHorizontal: wp('3.5%'),
    height: hp('5.5%'),
  },
  searchIcon: {
    marginRight: wp('2%'),
  },
  searchInput: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.8%'),
    color: Colors.textPrimary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('5%'),
    paddingBottom: hp('20%'),
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: hp('1.5%'),
  },
  subEmergencyCard: {
    width: wp('43%'),
    height: wp('43%'),
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    padding: wp('3%'),
  },
  iconCircle: {
    width: wp('11%'),
    height: wp('11%'),
    borderRadius: wp('5.5%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1.5%'),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  subEmergencyTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.6%'),
    color: Colors.textPrimary,
    textAlign: 'center',
    lineHeight: hp('2.2%'),
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: wp('5%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  sosContainer: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('50%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: hp('1.5%'),
    overflow: 'hidden',
    position: 'relative',
  },
  sosTrack: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  sosText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginRight: wp('1%'),
  },
  chevronContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevronMiddle: {
    opacity: 0.6,
    marginLeft: -wp('0.8%'),
  },
  chevronLast: {
    opacity: 0.3,
    marginLeft: -wp('0.8%'),
  },
  sosButton: {
    position: 'absolute',
    left: wp('1.2%'),
    top: wp('1.2%'),
    bottom: wp('1.2%'),
    aspectRatio: 1,
    borderRadius: wp('50%'),
    backgroundColor: Colors.accentRed,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accentRed,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  backToCategoriesButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: hp('0.8%'),
  },
  backButtonText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.3%'),
    color: Colors.textTertiary,
  },
  homeIndicator: {
    width: wp('32%'),
    height: hp('0.4%'),
    backgroundColor: Colors.borderLight,
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('1.5%'),
  },
});

export default SubEmergencyScreen;