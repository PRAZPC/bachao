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

const ApplicationSubmittedScreen = () => {
  const router = useRouter();

  const handleGoHome = () => {
    router.push('/(online)/home');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLightAlt} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      <View style={styles.content}>
        {/* Success Icon */}
        <View style={styles.successIconContainer}>
          <View style={styles.successCircle}>
            <MaterialIcons
              name="check-circle"
              size={wp('25%')}
              color={Colors.success}
            />
          </View>
        </View>

        {/* Title */}
        <Text style={styles.title}>Application Submitted!</Text>

        {/* Description */}
        <Text style={styles.description}>
          Your Guardian application has been successfully submitted to{' '}
          <Text style={styles.boldText}>[Organization Name]</Text>.
        </Text>

        {/* Status Info */}
        <View style={styles.statusCard}>
          <MaterialIcons
            name="hourglass-top"
            size={wp('6%')}
            color={Colors.warning}
          />
          <View style={styles.statusContent}>
            <Text style={styles.statusTitle}>Under Review</Text>
            <Text style={styles.statusText}>
              Your application is now being reviewed by your organization's administrator.
            </Text>
          </View>
        </View>

        {/* Timeline Info */}
        <View style={styles.timelineCard}>
          <View style={styles.timelineItem}>
            <View style={[styles.timelineDot, styles.timelineDotCompleted]} />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTitle}>Application Submitted</Text>
              <Text style={styles.timelineText}>Just now</Text>
            </View>
          </View>
          <View style={styles.timelineItem}>
            <View style={[styles.timelineDot, styles.timelineDotCurrent]} />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTitle}>Organization Review</Text>
              <Text style={styles.timelineText}>2-5 business days</Text>
            </View>
          </View>
          <View style={styles.timelineItem}>
            <View style={styles.timelineDot} />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTitle}>Background Check</Text>
              <Text style={styles.timelineText}>Upon approval</Text>
            </View>
          </View>
          <View style={styles.timelineItem}>
            <View style={styles.timelineDot} />
            <View style={styles.timelineContent}>
              <Text style={styles.timelineTitle}>Training & Onboarding</Text>
              <Text style={styles.timelineText}>Final step</Text>
            </View>
          </View>
        </View>

        {/* Next Steps */}
        <View style={styles.nextStepsCard}>
          <MaterialIcons
            name="info"
            size={wp('5%')}
            color={Colors.info}
          />
          <View style={styles.nextStepsContent}>
            <Text style={styles.nextStepsTitle}>What happens next?</Text>
            <Text style={styles.nextStepsText}>
              • You'll receive an email confirmation{'\n'}
              • Organization admin will review your credentials{'\n'}
              • Background verification may be required{'\n'}
              • You'll be notified once approved
            </Text>
          </View>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.bottomActionArea}>
        <TouchableOpacity
          style={styles.homeButton}
          onPress={handleGoHome}
          activeOpacity={0.95}
        >
          <Text style={styles.homeButtonText}>Go to Home</Text>
          <MaterialIcons
            name="home"
            size={wp('5%')}
            color={Colors.white}
            style={styles.homeIcon}
          />
        </TouchableOpacity>

        <TouchableOpacity style={styles.viewStatusButton}>
          <Text style={styles.viewStatusText}>View Application Status</Text>
        </TouchableOpacity>

        {/* Home Indicator */}
        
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
  content: {
    flex: 1,
    paddingHorizontal: wp('6%'),
    paddingTop: hp('4%'),
  },
  successIconContainer: {
    alignItems: 'center',
    marginBottom: hp('4%'),
  },
  successCircle: {
    width: wp('30%'),
    height: wp('30%'),
    borderRadius: wp('15%'),
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#D1FAE5',
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('8%'),
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: hp('2%'),
    lineHeight: hp('4.5%'),
  },
  description: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: hp('3%'),
    marginBottom: hp('4%'),
  },
  boldText: {
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  statusCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    borderRadius: wp('3%'),
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    marginBottom: hp('3%'),
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusContent: {
    flex: 1,
  },
  statusTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  statusText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
  },
  timelineCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    padding: wp('4%'),
    marginBottom: hp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: hp('2.5%'),
  },
  timelineDot: {
    width: wp('3%'),
    height: wp('3%'),
    borderRadius: wp('1.5%'),
    backgroundColor: Colors.borderLight,
    marginTop: wp('1%'),
    marginRight: wp('3%'),
  },
  timelineDotCompleted: {
    backgroundColor: Colors.success,
  },
  timelineDotCurrent: {
    backgroundColor: Colors.warning,
  },
  timelineContent: {
    flex: 1,
  },
  timelineTitle: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  timelineText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
  },
  nextStepsCard: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: wp('3%'),
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    marginBottom: hp('2%'),
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  nextStepsContent: {
    flex: 1,
  },
  nextStepsTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.info,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('1%'),
  },
  nextStepsText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
  },
  bottomActionArea: {
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLightAlt,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  homeButton: {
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
    marginBottom: hp('2%'),
  },
  homeButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
  },
  homeIcon: {
    marginLeft: wp('2%'),
  },
  viewStatusButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: hp('1%'),
  },
  viewStatusText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.5%'),
    color: Colors.textTertiary,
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

export default ApplicationSubmittedScreen;