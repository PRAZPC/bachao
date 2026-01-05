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
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';

const SOSPreviewScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emergencyType = params.type as string || 'medical';
  const subType = params.subtype as string || 'heart';

  const getEmergencyDetails = () => {
    switch (emergencyType) {
      case 'medical':
        return {
          type: 'Medical',
          subType: 'Chest Pain / Heart Issue',
          color: Colors.medical.icon,
          bgColor: Colors.medical.light,
          icon: 'heart',
        };
      case 'police':
        return {
          type: 'Police',
          subType: 'Police Assistance Required',
          color: Colors.police.icon,
          bgColor: Colors.police.light,
          icon: 'local-police',
        };
      case 'fire':
        return {
          type: 'Fire',
          subType: 'Fire Emergency',
          color: Colors.fire.icon,
          bgColor: Colors.fire.light,
          icon: 'local-fire-department',
        };
      default:
        return {
          type: 'Emergency',
          subType: 'Emergency Assistance Required',
          color: Colors.primary,
          bgColor: Colors.surfaceLight,
          icon: 'warning',
        };
    }
  };

  const emergency = getEmergencyDetails();

  const handleSendSOS = () => {
    // Navigate to SMS app or show success message
    // router.push('/(main)');
  };

  const handleBack = () => {
    router.back();
  };

  const handleEdit = () => {
    // Navigate back to edit
    router.back();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLight} />
      
      {/* Status Bar Spacer */}
      <View style={styles.statusBarSpacer} />
      
      {/* Header */}
      <View style={styles.header}>

        
        {/* Back Button and Title */}
        <View style={styles.titleContainer}>
          <TouchableOpacity style={styles.backButton} onPress={handleBack}>
            <MaterialIcons
              name="arrow-back"
              size={wp('6%')}
              color={Colors.textSecondary}
            />
          </TouchableOpacity>
          <View style={styles.titleContent}>
            <Text style={styles.finalReviewLabel}>Final Review</Text>
            <Text style={styles.title}>Confirm SOS</Text>
          </View>
        </View>
      </View>

      {/* Scrollable Content */}
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Emergency Type Card */}
        <View style={[styles.emergencyCard, { backgroundColor: emergency.bgColor }]}>
          <View style={styles.emergencyCardContent}>
            <View style={styles.emergencyTextContainer}>
              <Text style={styles.emergencyTypeLabel}>Sub-Emergency Type</Text>
              <Text style={styles.emergencySubType}>{emergency.subType}</Text>
              <Text style={styles.emergencyCategory}>{emergency.type} Category</Text>
            </View>
          </View>
        </View>

        {/* Location and ID Cards */}
        <View style={styles.infoGrid}>
          {/* Location Card */}
          <View style={styles.infoCard}>
            <View style={styles.infoHeader}>
              <MaterialIcons
                name="near-me"
                size={wp('5%')}
                color={Colors.textTertiary}
              />
              <Text style={styles.infoLabel}>Location</Text>
            </View>
            <Text style={styles.coordinate}>27.717° N</Text>
            <Text style={styles.coordinate}>85.324° E</Text>
            <View style={styles.gpsStatus}>
              <View style={styles.gpsDot} />
              <Text style={styles.gpsText}>GPS Locked (&lt; 5m)</Text>
            </View>
          </View>

          {/* ID Card */}
          <View style={styles.infoCard}>
            <View style={styles.infoHeader}>
              <MaterialIcons
                name="fingerprint"
                size={wp('5%')}
                color={Colors.textTertiary}
              />
              <Text style={styles.infoLabel}>ID & Status</Text>
            </View>
            <Text style={styles.userId}>USR-928X</Text>
            <Text style={styles.statusText}>Battery: 42%</Text>
            <Text style={styles.statusText}>Storage: Encrypted</Text>
          </View>
        </View>

        {/* Generated Message Payload */}
        <View style={styles.payloadContainer}>
          <View style={styles.payloadHeader}>
            <Text style={styles.payloadLabel}>Generated Message Payload</Text>
            <MaterialIcons
              name="lock"
              size={wp('4%')}
              color={Colors.textTertiary}
            />
          </View>
          <View style={styles.payloadCode}>
            <Text style={styles.codeText}>
              <Text style={styles.codeRed}>SOS:MED:HRT</Text>
              //LOC:27.71,85.32//T:140522//BAT:42//UID:928X//V:2.1
            </Text>
          </View>
          <Text style={styles.payloadNote}>
            This compact string ensures delivery over 2G/SMS.
          </Text>
        </View>

        {/* Dual-Dispatch Target */}
        <View style={styles.dispatchContainer}>
          <Text style={styles.dispatchLabel}>Dual-Dispatch Target</Text>
          <View style={styles.dispatchGrid}>
            <View style={[styles.dispatchCard, { backgroundColor: Colors.police.light }]}>
              <MaterialIcons
                name="local-police"
                size={wp('6%')}
                color={Colors.police.icon}
              />
              <View style={styles.dispatchText}>
                <Text style={styles.dispatchTitle}>Official</Text>
                <Text style={styles.dispatchSubtitle}>Police Ctrl</Text>
              </View>
            </View>
            <View style={[styles.dispatchCard, { backgroundColor: Colors.fire.light }]}>
              <MaterialIcons
                name="diversity-1"
                size={wp('6%')}
                color={Colors.fire.icon}
              />
              <View style={styles.dispatchText}>
                <Text style={styles.dispatchTitle}>Guardians</Text>
                <Text style={styles.dispatchSubtitle}>3 Nearby</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area */}
      <View style={styles.bottomActionArea}>
        {/* Send SOS Button */}
        <TouchableOpacity
          style={styles.sendSOSButton}
          onPress={handleSendSOS}
          activeOpacity={0.9}
        >
          <MaterialIcons
            name="broadcast-on-personal"
            size={wp('7%')}
            color={Colors.white}
          />
          <Text style={styles.sendSOSText}>SEND SOS NOW</Text>
        </TouchableOpacity>

        {/* Edit Details Button */}
        <TouchableOpacity style={styles.editButton} onPress={handleEdit}>
          <MaterialIcons
            name="edit"
            size={wp('4%')}
            color={Colors.textTertiary}
          />
          <Text style={styles.editButtonText}>Edit Details</Text>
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
    paddingHorizontal: wp('6%'),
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
    paddingVertical: hp('0.8%'),
    marginBottom: hp('2%'),
  },
  offlineText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginLeft: wp('1.5%'),
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: wp('3%'),
  },
  titleContent: {
    flex: 1,
  },
  finalReviewLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: hp('0.5%'),
  },
  title: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('7%'),
    color: Colors.textPrimary,
    lineHeight: hp('4.5%'),
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('6%'),
    paddingBottom: hp('25%'),
  },
  emergencyCard: {
    borderRadius: wp('6%'),
    padding: wp('5%'),
    marginBottom: hp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  emergencyCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emergencyIcon: {
    width: wp('14%'),
    height: wp('14%'),
    borderRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp('4%'),
  },
  emergencyTextContainer: {
    flex: 1,
  },
  emergencyTypeLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.accentRed,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('0.5%'),
  },
  emergencySubType: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('5%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  emergencyCategory: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.5%'),
    color: Colors.textSecondary,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: wp('3%'),
    marginBottom: hp('3%'),
  },
  infoCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('1.5%'),
    gap: wp('2%'),
  },
  infoLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('2.8%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  coordinate: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  gpsStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: hp('0.5%'),
    gap: wp('1%'),
  },
  gpsDot: {
    width: wp('1%'),
    height: wp('1%'),
    borderRadius: wp('0.5%'),
    backgroundColor: Colors.success,
  },
  gpsText: {
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('2.5%'),
    color: Colors.success,
  },
  userId: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  statusText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('2.5%'),
    color: Colors.textSecondary,
  },
  payloadContainer: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  payloadHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: hp('2%'),
  },
  payloadLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('2.8%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  payloadCode: {
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    padding: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  codeText: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('3%'),
    color: Colors.textSecondary,
  },
  codeRed: {
    color: Colors.accentRed,
    fontFamily: 'PublicSans_700Bold',
  },
  payloadNote: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('2.5%'),
    color: Colors.textTertiary,
    textAlign: 'center',
    marginTop: hp('1%'),
  },
  dispatchContainer: {
    marginBottom: hp('3%'),
  },
  dispatchLabel: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3%'),
    color: Colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: hp('1.5%'),
    paddingLeft: wp('1%'),
  },
  dispatchGrid: {
    flexDirection: 'row',
    gap: wp('3%'),
  },
  dispatchCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: wp('3%'),
    padding: wp('3%'),
    gap: wp('2%'),
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  dispatchText: {
    flex: 1,
  },
  dispatchTitle: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('3.5%'),
    color: Colors.textPrimary,
  },
  dispatchSubtitle: {
    fontFamily: 'PublicSans_400Regular',
    fontSize: wp('2.5%'),
    color: Colors.textSecondary,
  },
  bottomActionArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: wp('6%'),
    paddingBottom: hp('2%'),
    backgroundColor: Colors.backgroundLight,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  sendSOSButton: {
    width: '100%',
    backgroundColor: Colors.accentRed,
    borderRadius: wp('4%'),
    paddingVertical: hp('3%'),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp('3%'),
    shadowColor: Colors.accentRed,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
    marginBottom: hp('2%'),
  },
  sendSOSText: {
    fontFamily: 'PublicSans_700Bold',
    fontSize: wp('4.5%'),
    color: Colors.white,
    letterSpacing: 0.5,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp('1%'),
    paddingVertical: hp('1%'),
  },
  editButtonText: {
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

export default SOSPreviewScreen;