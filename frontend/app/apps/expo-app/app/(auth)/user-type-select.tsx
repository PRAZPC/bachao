import React, { useState } from 'react';
import {
  View,
  Text,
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

const SelectTypeScreen = () => {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<string>('');

  const userTypes = [
    {
      id: 'citizen',
      title: 'Citizen',
      description: 'I need safety alerts and emergency assistance.',
      icon: 'person',
      iconColor: '#141414',
      iconBg: '#F7F7F7',
    },
    {
      id: 'guardian',
      title: 'Guardian',
      description: 'I am part of a local community response unit.',
      icon: 'shield',
      iconColor: '#FF4D4D',
      iconBg: '#FFF0F0',
    },
    {
      id: 'volunteer',
      title: 'Volunteer',
      description: 'I am a verified medical or logistics volunteer.',
      icon: 'volunteer-activism',
      iconColor: '#3B82F6',
      iconBg: '#EFF6FF',
    },
    {
      id: 'organization',
      title: 'Organization',
      description: 'We are a verified NGO or emergency service provider.',
      icon: 'apartment',
      iconColor: '#f63b86ff',
      iconBg: '#ffeff0ff',
    },
  ];

  const { session_id } = useLocalSearchParams<{ session_id: string }>();

  const handleContinue = () => {
    console.log('=== handleContinue called ===');
    console.log('selectedType:', selectedType);
    console.log('session_id:', session_id);

    if (!selectedType) {
      console.log('No type selected, showing alert');
      alert('Please select a user type');
      return;
    }

    // Pass session_id to the next screen
    const params = session_id ? { session_id } : {};
    console.log('Navigation params:', params);

    if (selectedType === 'citizen') {
      console.log('Navigating to civilian form');
      router.push({ pathname: '/(auth)/(profile-forms)/civilian', params });
    } else if (selectedType === 'organization') {
      console.log('Navigating to organization form');
      router.push({ pathname: '/(auth)/(profile-forms)/organization', params });
    } else if (selectedType === 'guardian') {
      console.log('Navigating to guardian form');
      router.push({ pathname: '/(auth)/(profile-forms)/guardian', params });
    } else if (selectedType === 'volunteer') {
      console.log('Navigating to volunteer form');
      router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc', params });
    }

    console.log('=== handleContinue finished ===');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.progressIndicator}>
          <View style={styles.progressActive} />
          <View style={styles.progressActive} />
          <View style={styles.progressInactive} />
        </View>

        <Text style={styles.title}>Choose your role</Text>
        <Text style={styles.subtitle}>
          To provide the best emergency support, we need to know how you fit into the network.
        </Text>
      </View>

      {/* Scrollable Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Role Cards */}
        <View style={styles.cardsContainer}>
          {userTypes.map(type => (
            <TouchableOpacity
              key={type.id}
              style={[
                styles.card,
                selectedType === type.id && styles.cardSelected,
              ]}
              onPress={() => setSelectedType(type.id)}
              activeOpacity={0.7}
            >
              {/* Icon */}
              <View style={[
                styles.iconContainer,
                { backgroundColor: type.iconBg },
                selectedType === type.id && styles.iconContainerSelected,
              ]}>
                <MaterialIcons
                  name={type.icon as any}
                  size={wp('7%')}
                  color={selectedType === type.id ? '#FFFFFF' : type.iconColor}
                />
              </View>

              {/* Text Content */}
              <View style={styles.textContainer}>
                <Text style={styles.cardTitle}>{type.title}</Text>
                <Text style={styles.cardDescription}>{type.description}</Text>
              </View>

              {/* Checkmark */}
              {selectedType === type.id && (
                <View style={styles.checkmark}>
                  <MaterialIcons
                    name="check"
                    size={wp('4%')}
                    color="#FFFFFF"
                  />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* Info Box */}
        <View style={styles.infoBox}>
          <MaterialIcons
            name="info"
            size={wp('5%')}
            color="#9CA3AF"
          />
          <View style={styles.infoContent}>
            <Text style={styles.infoTitle}>Why this matters</Text>
            <Text style={styles.infoText}>
              Your role determines your access to the offline mesh network during outages.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        {/* Gradient Overlay */}
        <View style={styles.gradientOverlay} />

        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            !selectedType && styles.continueButtonDisabled,
          ]}
          onPress={handleContinue}
          disabled={!selectedType}
          activeOpacity={0.95}
        >
          <Text style={styles.continueButtonText}>Confirm & Continue</Text>
          <MaterialIcons
            name="arrow-forward"
            size={wp('5%')}
            color="#FFFFFF"
            style={styles.arrowIcon}
          />
        </TouchableOpacity>
        {/* Secondary Button */}
        <TouchableOpacity style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>What's the difference?</Text>
        </TouchableOpacity>

        {/* Home Indicator */}

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  statusBarSpacer: {
    height: hp('3%'),
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('3%'),
    backgroundColor: '#FFFFFF',
  },
  progressIndicator: {
    flexDirection: 'row',
    gap: wp('1%'),
    marginBottom: hp('3%'),
  },
  progressActive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: '#141414',
    borderRadius: wp('0.5%'),
  },
  progressInactive: {
    width: wp('8%'),
    height: hp('0.5%'),
    backgroundColor: '#E5E7EB',
    borderRadius: wp('0.5%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('8%'),
    color: '#141414',
    marginBottom: hp('1%'),
    lineHeight: hp('4.5%'),
  },
  subtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: '#6B7280',
    lineHeight: hp('3%'),
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('25%'), // Extra padding for sticky button
  },
  cardsContainer: {
    gap: hp('2%'),
    marginBottom: hp('4%'),
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: wp('4%'),
    borderWidth: 2,
    borderColor: '#F3F4F6',
    padding: wp('5%'),
    gap: wp('4%'),
  },
  cardSelected: {
    borderColor: '#141414',
    backgroundColor: '#F8F9FA',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  iconContainer: {
    width: wp('14%'),
    height: wp('14%'),
    borderRadius: wp('3.5%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSelected: {
    backgroundColor: '#141414',
  },
  textContainer: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#141414',
    marginBottom: hp('0.5%'),
  },
  cardDescription: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: '#6B7280',
    lineHeight: hp('2.5%'),
  },
  checkmark: {
    width: wp('6%'),
    height: wp('6%'),
    borderRadius: wp('3%'),
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: '#F3F4F6',
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('0.5%'),
  },
  infoText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: '#6B7280',
    lineHeight: hp('2.5%'),
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  gradientOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#FFFFFF',
  },
  continueButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: '#141414',
    borderRadius: wp('3.5%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#141414',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
    marginBottom: hp('2%'),
  },
  continueButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: '#FFFFFF',
  },
  arrowIcon: {
    marginLeft: wp('2%'),
  },
  secondaryButton: {
    width: '100%',
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.5%'),
    color: '#6B7280',
  },
  homeIndicator: {
    width: wp('32%'),
    height: hp('0.4%'),
    backgroundColor: '#E5E7EB',
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('2%'),
  },
  continueButtonDisabled: {
    backgroundColor: '#9CA3AF',
    opacity: 0.7,
  },
});

export default SelectTypeScreen;