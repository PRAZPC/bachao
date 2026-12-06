import React from 'react';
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
import { useRouter } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../config/colors';

const ApplicationSubmittedScreen = () => {
  const router = useRouter();

  const handleGoToDashboard = () => {
    router.push('/(online)/home');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLightAlt} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {/* Success Icon */}
          <View style={styles.successCircle}>
            <MaterialIcons
              name="check-circle"
              size={wp('25%')}
              color={Colors.success}
            />
          </View>

          {/* Title */}
          <Text style={styles.title}>Application Submitted!</Text>

          {/* Subtitle */}
          <Text style={styles.subtitle}>
            Your volunteer application has been received and is under review.
          </Text>

          {/* Details Card */}
          <View style={styles.detailsCard}>
            <View style={styles.detailItem}>
              <MaterialIcons
                name="schedule"
                size={wp('6%')}
                color={Colors.textSecondary}
              />
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>Processing Time</Text>
                <Text style={styles.detailValue}>24-48 Hours</Text>
              </View>
            </View>

            <View style={styles.separator} />

            <View style={styles.detailItem}>
              <MaterialIcons
                name="notifications"
                size={wp('6%')}
                color={Colors.textSecondary}
              />
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>Status Updates</Text>
                <Text style={styles.detailValue}>Email & Push Notifications</Text>
              </View>
            </View>

            <View style={styles.separator} />

            <View style={styles.detailItem}>
              <MaterialIcons
                name="support-agent"
                size={wp('6%')}
                color={Colors.textSecondary}
              />
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>Support</Text>
                <Text style={styles.detailValue}>help@bachau.org</Text>
              </View>
            </View>
          </View>

          {/* Next Steps */}
          <View style={styles.nextStepsCard}>
            <Text style={styles.nextStepsTitle}>What's Next?</Text>
            
            <View style={styles.stepItem}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>1</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Document Verification</Text>
                <Text style={styles.stepDescription}>
                  Our team will verify your uploaded documents against official records.
                </Text>
              </View>
            </View>

            <View style={styles.stepItem}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>2</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Background Check</Text>
                <Text style={styles.stepDescription}>
                  Required security clearance and professional background verification.
                </Text>
              </View>
            </View>

            <View style={styles.stepItem}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>3</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Network Onboarding</Text>
                <Text style={styles.stepDescription}>
                  Access to emergency dispatch system and guardian network.
                </Text>
              </View>
            </View>
          </View>

          {/* Note */}
          <View style={styles.noteCard}>
            <MaterialIcons
              name="info"
              size={wp('5%')}
              color={Colors.info}
            />
            <Text style={styles.noteText}>
              You can track your application status in the{' '}
              <Text style={styles.boldText}>Profile → Application Status</Text>{' '}
              section once logged in.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleGoToDashboard}
          activeOpacity={0.95}
        >
          <Text style={styles.continueButtonText}>Go to Dashboard</Text>
          <MaterialIcons
            name="arrow-forward"
            size={wp('5%')}
            color={Colors.white}
            style={styles.arrowIcon}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => router.push('/(online)/volunteer-status' as any)}
        >
          <Text style={styles.secondaryButtonText}>View Application Details</Text>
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
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('25%'),
  },
  content: {
    alignItems: 'center',
    paddingTop: hp('2%'),
  },
  successCircle: {
    marginBottom: hp('4%'),
    marginTop: hp('2%'),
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
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('4%'),
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: hp('6%'),
    lineHeight: hp('3%'),
    paddingHorizontal: wp('2%'),
  },
  detailsCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('5%'),
    width: '100%',
    marginBottom: hp('4%'),
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('4%'),
  },
  detailText: {
    flex: 1,
  },
  detailLabel: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    marginBottom: hp('0.5%'),
  },
  detailValue: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: hp('2.5%'),
  },
  nextStepsCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: wp('5%'),
    width: '100%',
    marginBottom: hp('4%'),
  },
  nextStepsTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('5%'),
    color: Colors.textPrimary,
    marginBottom: hp('3%'),
  },
  stepItem: {
    flexDirection: 'row',
    marginBottom: hp('3%'),
    gap: wp('4%'),
  },
  stepNumber: {
    width: wp('8%'),
    height: wp('8%'),
    borderRadius: wp('4%'),
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4%'),
    color: Colors.white,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('4%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  stepDescription: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
    lineHeight: hp('2.5%'),
  },
  noteCard: {
    flexDirection: 'row',
    backgroundColor: Colors.info,
    opacity: 0.1,
    borderRadius: wp('3%'),
    padding: wp('4%'),
    gap: wp('3%'),
    alignItems: 'flex-start',
    width: '100%',
  },
  noteText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3.5%'),
    color: Colors.textPrimary,
    lineHeight: hp('2.5%'),
    flex: 1,
  },
  boldText: {
    fontFamily: 'PublicSans_700Bold',
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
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
    marginBottom: hp('2%'),
  },
  continueButtonText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
  },
  arrowIcon: {
    marginLeft: wp('2%'),
  },
  secondaryButton: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: hp('1%'),
  },
  secondaryButtonText: {
    fontFamily: 'PublicSans_600SemiBold',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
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