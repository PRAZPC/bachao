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

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const SOSPreviewScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emergencyType = params.type as string || 'medical';
  const subType = params.subtype as string || 'heart';
  const [countdown, setCountdown] = useState(5);

  const getEmergencyDetails = () => {
    switch (emergencyType) {
      case 'medical':
        return {
          type: 'Medical',
          subType: 'Heart Attack',
          color: Colors.medical.icon,
          lightColor: Colors.white,
          icon: 'monitor-heart' as const,
        };
      case 'police':
        return {
          type: 'Police',
          subType: 'Assault',
          color: Colors.police.icon,
          lightColor: Colors.police.light,
          icon: 'security' as const,
        };
      case 'fire':
        return {
          type: 'Fire',
          subType: 'Fire Outbreak',
          color: Colors.fire.icon,
          lightColor: Colors.fire.light,
          icon: 'local-fire-department' as const,
        };
      case 'guardian':
        return {
          type: 'Guardian',
          subType: 'Community Alert',
          color: Colors.guardian.icon,
          lightColor: Colors.guardian.light,
          icon: 'diversity-3' as const,
        };
      case 'disaster':
        return {
          type: 'Disaster',
          subType: 'Earthquake',
          color: Colors.disaster.icon,
          lightColor: Colors.disaster.light,
          icon: 'flood' as const,
        };
      case 'safety':
        return {
          type: 'Safety',
          subType: 'Harassment',
          color: Colors.safety.icon,
          lightColor: Colors.safety.light,
          icon: 'shield' as const,
        };
      default:
        return {
          type: 'Emergency',
          subType: 'Emergency Assistance',
          color: Colors.accentRed,
          lightColor: Colors.surfaceLight,
          icon: 'warning' as const,
        };
    }
  };

  const emergency = getEmergencyDetails();

  // Countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  const handleSendSOS = () => {
    // Send SMS with encoded data
    const message = `SOS:${emergency.type.toUpperCase().substring(0, 3)}:${emergency.subType.toUpperCase().substring(0, 3)}//LOC:27.717,85.324//T:${Date.now()}//V:1.0`;
    
    // Navigate to SMS app
    router.push({
      pathname: '/(online)/home',
      params: { emergencyType, subType }
    });
  };

  const handleCancel = () => {
    router.back();
  };

  const handleBack = () => {
    router.back();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLight} />
      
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
                <Text style={styles.finalReviewLabel}>REVIEW & SEND</Text>
                <Text style={styles.appName}>SOS Alert</Text>
              </View>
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
                <Text style={styles.finalReviewLabel}>REVIEW & SEND</Text>
                <Text style={styles.appName}>SOS Alert</Text>
              </View>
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
        {/* Emergency Type Card */}
        <View style={[styles.emergencyCard, { backgroundColor: emergency.lightColor }]}>
          <View style={styles.emergencyCardContent}>
            <View style={[styles.emergencyIcon, { backgroundColor: Colors.white }]}>
              <MaterialIcons
                name={emergency.icon}
                size={wp('7%')}
                color={emergency.color}
              />
            </View>
            <View style={styles.emergencyTextContainer}>
              <Text style={styles.emergencyTypeLabel}>{emergency.type.toUpperCase()}</Text>
              <Text style={styles.emergencySubType}>{emergency.subType}</Text>
            </View>
          </View>
        </View>

        {/* Location Information */}
{/* Location Information */}
<View style={styles.locationContainer}>
  <Text style={styles.locationTitle}>Your Location</Text>
  <View style={styles.locationCard}>
    {/* Top Row - Address and Accuracy */}
    <View style={styles.locationTopRow}>
      <View style={styles.locationAddressContainer}>
        <MaterialIcons
          name="location-on"
          size={wp('5%')}
          color={Colors.accentRed}
          style={styles.locationIcon}
        />
        <View>
          <Text style={styles.locationArea}>Thamel, Kathmandu</Text>
          <Text style={styles.locationCity}>Kathmandu Valley, Nepal</Text>
        </View>
      </View>
      <View style={styles.accuracyBadge}>
        <MaterialIcons
          name="gps-fixed"
          size={wp('3.5%')}
          color="#10B981"
        />
        <Text style={styles.accuracyText}>GPS</Text>
      </View>
    </View>

    {/* Coordinates Display - Modern Layout */}
    <View style={styles.coordinatesSection}>
      <View style={styles.coordinateRow}>
        <View style={styles.coordinateLabelContainer}>
          <MaterialIcons
            name="north"
            size={wp('3.5%')}
            color={Colors.neutral[500]}
          />
          <Text style={styles.coordinateLabel}>Latitude</Text>
        </View>
        <Text style={styles.coordinateValue}>27.717245°</Text>
      </View>
      
      <View style={styles.coordinateDivider} />
      
      <View style={styles.coordinateRow}>
        <View style={styles.coordinateLabelContainer}>
          <MaterialIcons
            name="east"
            size={wp('3.5%')}
            color={Colors.neutral[500]}
          />
          <Text style={styles.coordinateLabel}>Longitude</Text>
        </View>
        <Text style={styles.coordinateValue}>85.324180°</Text>
      </View>
    </View>
  </View>
</View>

        {/* Dual Dispatch */}
        <View style={styles.dispatchContainer}>
          <Text style={styles.dispatchTitle}>Alert Will Be Sent To</Text>
          <View style={styles.dispatchCards}>
            <View style={[styles.dispatchCard, { backgroundColor: Colors.surfaceLight }]}>
              <View style={styles.dispatchIconContainer}>
                <MaterialIcons
                  name="local-police"
                  size={wp('6%')}
                  color="#2563EB"
                />
              </View>
              <View style={styles.dispatchTextContainer}>
                <Text style={styles.dispatchName}>Emergency Services</Text>
                <Text style={styles.dispatchDescription}>Nearest authorities</Text>
              </View>
            </View>
            <View style={[styles.dispatchCard, { backgroundColor: Colors.surfaceLight }]}>
              <View style={styles.dispatchIconContainer}>
                <MaterialIcons
                  name="group"
                  size={wp('6%')}
                  color="#059669"
                />
              </View>
              <View style={styles.dispatchTextContainer}>
                <Text style={styles.dispatchName}>Guardians Nearby</Text>
                <Text style={styles.dispatchDescription}>3 responders in area</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Information Note */}
        <View style={styles.noteContainer}>
          <MaterialIcons
            name="info"
            size={wp('4.5%')}
            color={Colors.neutral[500]}
          />
          <Text style={styles.noteText}>
            Your alert includes location and emergency type. Response typically takes 2-5 minutes.
          </Text>
        </View>
      </ScrollView>

      {/* Bottom Action Area */}
      <View style={styles.bottomContainer}>

        {/* SOS Send Button */}
        <TouchableOpacity
          style={[styles.sendSOSButton, countdown === 0 && styles.sendSOSButtonActive]}
          onPress={handleSendSOS}
          disabled={countdown > 0}
          activeOpacity={0.9}
        >
          <View style={styles.sendSOSButtonInner}>
            <MaterialIcons
              name="send"
              size={wp('6%')}
              color={Colors.white}
              style={styles.sendIcon}
            />
            <Text style={styles.sendSOSText}>
              {countdown > 0 ? `Review the details... (${countdown})` : 'SEND SOS ALERT'}
            </Text>
          </View>
        </TouchableOpacity>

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
    backgroundColor: Colors.backgroundLight + 'CC',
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
  finalReviewLabel: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  appName: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_800ExtraBold',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    lineHeight: wp('5.5%'),
  },
  scrollView: {
    flex: 1,
    marginTop: Platform.OS === 'ios' ? 100 : 80,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('30%'),
  },
  emergencyCard: {
    borderRadius: wp('5%'),
    padding: wp('5%'),
    marginBottom: hp('4%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  emergencyCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('4%'),
  },
  emergencyIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyTextContainer: {
    flex: 1,
  },
  emergencyTypeLabel: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[500],
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: hp('0.5%'),
  },
  emergencySubType: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
  },
  emergencyBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.white,
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.5%'),
    borderRadius: wp('2%'),
  },
  emergencyBadgeText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
  },
  locationContainer: {
    marginBottom: hp('4%'),
  },
  locationTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1.5%'),
  },
  locationCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('5%'),
    padding: wp('5%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('2.5%'),
    marginBottom: hp('2%'),
  },
  locationAddress: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  coordinatesContainer: {
    marginBottom: hp('2%'),
  },
  coordinate: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[600],
    marginBottom: hp('0.3%'),
  },
  gpsStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('1%'),
  },
  gpsDot: {
    width: wp('1.2%'),
    height: wp('1.2%'),
    borderRadius: wp('0.6%'),
    backgroundColor: '#10B981',
  },
  gpsText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_500Medium',
    color: '#10B981',
  },
  dispatchContainer: {
    marginBottom: hp('4%'),
  },
  dispatchTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1.5%'),
  },
  dispatchCards: {
    gap: wp('3%'),
  },
  dispatchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: wp('5%'),
    padding: wp('4%'),
    gap: wp('3%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  dispatchIconContainer: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dispatchTextContainer: {
    flex: 1,
  },
  dispatchName: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  dispatchDescription: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  noteContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    gap: wp('3%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  noteText: {
    flex: 1,
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[600],
    lineHeight: hp('2.2%'),
  },
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
    paddingHorizontal: wp('6%'),
    paddingTop: hp('2%'),
    paddingBottom: Platform.OS === 'ios' ? hp('4%') : hp('2%'),
  },
  countdownContainer: {
    alignItems: 'center',
    marginBottom: hp('1.5%'),
  },
  countdownText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.accentRed,
  },
  sendSOSButton: {
    backgroundColor: Colors.neutral[300],
    borderRadius: wp('4%'),
    marginBottom: hp('2%'),
    overflow: 'hidden',
  },
  sendSOSButtonActive: {
    backgroundColor: Colors.accentRed,
    shadowColor: Colors.accentRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  sendSOSButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp('2.5%'),
    gap: wp('3%'),
  },
  sendIcon: {
    marginBottom: -hp('0.3%'),
  },
  sendSOSText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
    letterSpacing: 0.5,
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: hp('1%'),
  },
  cancelButtonText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[500],
  },

locationTopRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginBottom: hp('3%'),
},
locationAddressContainer: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: wp('2.5%'),
  flex: 1,
},
locationIcon: {
  marginTop: -hp('0.2%'),
},
locationArea: {
  fontSize: wp('4%'),
  fontFamily: 'PublicSans_700Bold',
  color: Colors.textPrimary,
  marginBottom: hp('0.2%'),
},
locationCity: {
  fontSize: wp('2.8%'),
  fontFamily: 'PublicSans_400Regular',
  color: Colors.neutral[500],
},
accuracyBadge: {
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#ECFDF5',
  paddingHorizontal: wp('2.5%'),
  paddingVertical: hp('0.6%'),
  borderRadius: wp('2%'),
  gap: wp('1%'),
},
accuracyText: {
  fontSize: wp('2.8%'),
  fontFamily: 'PublicSans_600SemiBold',
  color: '#059669',
},
coordinatesSection: {
  backgroundColor: '#F8FAFC',
  borderRadius: wp('4%'),
  padding: wp('4%'),
  marginBottom: hp('3%'),
},
coordinateRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  marginVertical: hp('0.5%'),
},
coordinateLabelContainer: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: wp('1.5%'),
},
coordinateLabel: {
  fontSize: wp('3.2%'),
  fontFamily: 'PublicSans_500Medium',
  color: Colors.neutral[600],
},
coordinateValue: {
  fontSize: wp('3.8%'),
  fontFamily: 'PublicSans_700Bold',
  color: Colors.textPrimary,
  letterSpacing: 0.3,
},
coordinateDivider: {
  height: 1,
  backgroundColor: Colors.neutral[200],
  marginVertical: hp('1%'),
},
mapPreview: {
  alignItems: 'center',
},
mapGrid: {
  width: wp('40%'),
  height: wp('30%'),
  backgroundColor: '#F1F5F9',
  borderRadius: wp('3%'),
  overflow: 'hidden',
  position: 'relative',
  marginBottom: hp('1%'),
},
mapVerticalLine: {
  position: 'absolute',
  width: 1,
  height: '100%',
  backgroundColor: Colors.neutral[300],
  left: '50%',
  opacity: 0.3,
},
mapHorizontalLine: {
  position: 'absolute',
  width: '100%',
  height: 1,
  backgroundColor: Colors.neutral[300],
  top: '50%',
  opacity: 0.3,
},
mapPin: {
  position: 'absolute',
  left: '50%',
  top: '50%',
  transform: [{ translateX: -wp('1.5%') }, { translateY: -wp('2.5%') }],
},
mapPinOuter: {
  width: wp('3%'),
  height: wp('3%'),
  borderRadius: wp('1.5%'),
  backgroundColor: Colors.accentRed,
  alignItems: 'center',
  justifyContent: 'center',
},
mapPinInner: {
  width: wp('1.2%'),
  height: wp('1.2%'),
  borderRadius: wp('0.6%'),
  backgroundColor: Colors.white,
},
mapHint: {
  fontSize: wp('2.8%'),
  fontFamily: 'PublicSans_400Regular',
  color: Colors.neutral[500],
  textAlign: 'center',
}
});

export default SOSPreviewScreen;