import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../config/colors';

const ContactSoonScreen = () => {
  const router = useRouter();

  const handleGoToMain = () => {
    router.push('/(online)/organization-status' as any);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLightAlt} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      <View style={styles.contentContainer}>
        {/* Success Icon */}
        <View style={styles.iconContainer}>
          <MaterialIcons
            name="check-circle"
            size={wp('25%')}
            color={Colors.success}
          />
        </View>

        {/* Title */}
        <Text style={styles.title}>Thank You for Registering!</Text>

        {/* Subtitle */}
        <Text style={styles.subtitle}>
          Your organization profile has been submitted for verification.
        </Text>

        {/* Message Card */}
        <View style={styles.messageCard}>
          <MaterialIcons
            name="schedule"
            size={wp('8%')}
            color={Colors.accentRed}
            style={styles.messageIcon}
          />
          <Text style={styles.messageTitle}>You will be contacted soon</Text>
          <Text style={styles.messageText}>
            Our verification team will review your organization details within 
            <Text style={styles.highlightText}> 24-48 hours</Text>. 
            You'll receive an email or call for additional verification steps if needed.
          </Text>
        </View>

      </View>

      {/* Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        {/* Application status button */}
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleGoToMain}
          activeOpacity={0.95}
        >
          <Text style={styles.continueButtonText}>View application status</Text>
          <MaterialIcons
            name="dashboard"
            size={wp('5%')}
            color={Colors.white}
            style={styles.continueIcon}
          />
        </TouchableOpacity>

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLightAlt,
  },
  statusBarSpacer: {
    height: hp('3%'),
    backgroundColor: Colors.backgroundLightAlt,
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: wp('6%'),
    paddingTop: hp('5%'),
    alignItems: 'center',
  },
  iconContainer: {
    marginBottom: hp('4%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('8%'),
    color: Colors.textPrimary,
    marginBottom: hp('2%'),
    textAlign: 'center',
    lineHeight: hp('4.5%'),
  },
  subtitle: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('4.5%'),
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: hp('5%'),
    lineHeight: hp('3%'),
  },
  messageCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('6%'),
    alignItems: 'center',
    marginBottom: hp('4%'),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  messageIcon: {
    marginBottom: hp('2%'),
  },
  messageTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('5%'),
    color: Colors.textPrimary,
    marginBottom: hp('1.5%'),
    textAlign: 'center',
  },
  messageText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: hp('3%'),
  },
  highlightText: {
    color: Colors.accentRed,
    fontFamily: 'PublicSans_600SemiBold',
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    marginBottom: hp('3%'),
    width: '100%',
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('1%'),
  },
  infoText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
  },
  contactBox: {
    flexDirection: 'row',
    backgroundColor: '#FEF2F2',
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    width: '100%',
  },
  contactContent: {
    flex: 1,
  },
  contactTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('1%'),
  },
  contactText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.accentRed,
    lineHeight: hp('2.5%'),
  },
  bottomActionArea: {
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLightAlt,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  continueButton: {
    width: '100%',
    height: hp('7%'),
    backgroundColor: Colors.primary,
    borderRadius: wp('3.5%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  continueButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
  },
  continueIcon: {
    marginLeft: wp('2%'),
  },
  homeIndicator: {
    width: wp('32%'),
    height: hp('0.4%'),
    backgroundColor: Colors.borderLight,
    borderRadius: wp('0.2%'),
    alignSelf: 'center',
    marginTop: hp('2%'),
  },
});

export default ContactSoonScreen;