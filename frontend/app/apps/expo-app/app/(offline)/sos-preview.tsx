// frontend/app/expo-apps/app/(offline)/sos-preview.tsx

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
  Alert,
  Linking,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import { BlurView } from 'expo-blur';
import { setStringAsync } from 'expo-clipboard';
import { 
  getEmergencyTypeById,
  getSubEmergencyTypeById,
  getSubTypeDisplayName,
  getEmergencyNumber,
  getBackendCodeForEmergency,
  type EmergencyTypeId 
} from '../data/emergencyData';
import { 
  encodeSMS, 
  type IncidentData,
  getIncidentType,
  getForwardingReceiver  
} from '../utils/smsEncoder';
import {
  LocationService,
  type CachedLocation,
  type SOSLocation,
} from '../services/locationService';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  isInternetUsable,
  sendOnlineSOS,
  type OnlineSOSFailure,
} from '../services/sosDelivery';
import { SOSService } from '../services/api/sos.service';
import type { SOSStatusResponse } from '../services/api/types';
import {
  startSOSStatusPolling,
  describeSOSStatus,
  describeGuardianDistance,
} from '../services/sosStatusPoller';
import IncidentMap from '../../components/IncidentMap';
import {
  reporterPins,
  reporterRoute,
  reporterNote,
  routeSummary,
  reporterStep,
  reporterStepLabel,
  minutesAwayText,
  locationLine,
  severityLine,
} from '../services/reporterLive';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Where the online send stands. 'failed' keeps the report on screen so the person can retry or use SMS.
type SendStatus =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent'; reference: string; guardians: number }
  | { kind: 'failed'; failure: OnlineSOSFailure };

function describeFailure(failure: OnlineSOSFailure): string {
  switch (failure) {
    case 'session':
      return 'Your sign-in is no longer valid, so the server did not accept the alert.';
    case 'unreachable':
      return 'The server could not be reached.';
    case 'server':
      return 'The server had a problem.';
    default:
      return 'The server did not accept the alert.';
  }
}

const SOSPreviewScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const emergencyTypeId = params.type as EmergencyTypeId || 'medical';
  const subTypeId = params.subtype as string || ''; // empty = no kind picked, the report goes by type only
  const [countdown, setCountdown] = useState(5);
  const [currentLocation, setCurrentLocation] = useState<CachedLocation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [smsMessage, setSmsMessage] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [locationAccuracy, setLocationAccuracy] = useState<string>('Unknown');
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [sosLocation, setSosLocation] = useState<SOSLocation | null>(null);
  const locationUnavailable = sosLocation?.kind === 'unavailable';
  const { isOnline, canReachInternet } = useNetworkStatus();
  const [sendStatus, setSendStatus] = useState<SendStatus>({ kind: 'idle' });
  // What the server last said about the sent alert (null until the first check works).
  const [alertStatus, setAlertStatus] = useState<SOSStatusResponse | null>(null);

  // Get emergency type and sub-type details
  const emergencyType = getEmergencyTypeById(emergencyTypeId);
  const subEmergencyType = getSubEmergencyTypeById(emergencyTypeId, subTypeId);

  // Load location on component mount
  useEffect(() => {
    loadLocation();
  }, []);

  // Update SMS message when location is available
  useEffect(() => {
    if (currentLocation) {
      generateSMSMessage();
    }
  }, [currentLocation, emergencyTypeId, subTypeId]);

  // After an online send, follow what happens to the alert. A failed check never changes the "sent" banner.
  const sentReference = sendStatus.kind === 'sent' ? sendStatus.reference : null;
  useEffect(() => {
    if (!sentReference) return undefined;
    setAlertStatus(null);
    return startSOSStatusPolling({
      reference: sentReference,
      fetchStatus: (reference) => SOSService.getStatus(reference),
      onStatus: setAlertStatus,
    });
  }, [sentReference]);

  const loadLocation = async () => {
    try {
      setIsLoading(true);

      // A real position only: GPS, or the last known one. Never a made-up default.
      const result = await LocationService.getLocationForSOS();
      setSosLocation(result);

      if (result.kind === 'unavailable') {
        setCurrentLocation(null);
        setSmsMessage('');
        return;
      }

      const location: CachedLocation = {
        latitude: result.latitude,
        longitude: result.longitude,
        address: result.kind === 'fresh' ? 'Current GPS position' : 'Last known position',
        city: '',
        area: result.kind === 'fresh' ? 'Current Location' : 'Last Known Location',
        timestamp: result.timestamp,
        accuracy: result.accuracyM ?? 5000,
      };
      setCurrentLocation(location);
      updateLocationDisplay(location);
      updateLastUpdatedText(location.timestamp);
    } catch (error) {
      console.error('Error loading location:', error);
      setSosLocation({ kind: 'unavailable' });
      setCurrentLocation(null);
      setSmsMessage('');
    } finally {
      setIsLoading(false);
    }
  };

  const updateLocationDisplay = (location: CachedLocation) => {
    const displayInfo = LocationService.getLocationDisplay(location);
    setShowCoordinates(displayInfo.showCoordinates);
    setLocationAccuracy(displayInfo.accuracy);
  };

  const updateLastUpdatedText = (timestamp: number) => {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) {
      setLastUpdated('Just now');
    } else if (minutes < 60) {
      setLastUpdated(`${minutes}m ago`);
    } else if (hours < 24) {
      setLastUpdated(`${hours}h ago`);
    } else if (days < 7) {
      setLastUpdated(`${days}d ago`);
    } else {
      setLastUpdated('A while ago');
    }
  };

  const generateSMSMessage = () => {
    if (!currentLocation) return;

    try {
      // Map frontend ID to backend type
      const { encoderType: backendType } = getIncidentType(
        getBackendCodeForEmergency(emergencyTypeId, subTypeId),
      );
      
      const message = encodeSMS({
        type: backendType,
        subTypeKey: subEmergencyType ? `${emergencyTypeId}.${subTypeId}` : undefined,
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
      });

      setSmsMessage(message);
    } catch (error) {
      console.error('Error generating SMS:', error);
      // Never invent a position: without a valid message the send action stays blocked.
      setSmsMessage('');
    }
  };

  const getEmergencyDetails = () => {
    if (!emergencyType) {
      return {
        type: 'Emergency',
        subType: 'Emergency Assistance',
        color: Colors.accentRed,
        lightColor: Colors.surfaceLight,
        icon: 'warning' as const,
      };
    }

    return {
      type: emergencyType.title,
      subType: getSubTypeDisplayName(emergencyTypeId, subTypeId),
      color: emergencyType.color,
      lightColor: emergencyType.lightColor,
      icon: emergencyType.icon,
    };
  };

  // Countdown timer
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

const sendViaSms = async () => {
  if (!smsMessage || !currentLocation) {
    Alert.alert(
      locationUnavailable ? 'Location unavailable' : 'Error',
      locationUnavailable
        ? `We could not find your position. Turn on location and try again, or call ${getEmergencyNumber(emergencyTypeId)} directly.`
        : 'Unable to generate emergency message. Please try again.',
    );
    return;
  }

  // Use forwarding receiver instead of actual emergency number
  const targetNumber = getForwardingReceiver();
  if (!targetNumber) {
    Alert.alert(
      'SMS number not set',
      `This app has no valid number to send emergency texts to. Call ${getEmergencyNumber(emergencyTypeId)} directly.`,
    );
    return;
  }
  
  // Create SMS URL - IMPORTANT: Use tel: scheme for phone numbers
  // Remove spaces from phone number for proper URL formatting
  const cleanNumber = targetNumber.replace(/\s+/g, '');
  const smsUrl = `sms:${cleanNumber}?body=${encodeURIComponent(smsMessage)}`;
  
  
  try {
    // First check if we can open SMS app
    const canOpen = await Linking.canOpenURL(smsUrl);
    
    if (canOpen) {
      // Open SMS app with pre-filled message
      await Linking.openURL(smsUrl);
      
      // Show success message
      Alert.alert(
        'SMS Alert Ready',
        'Your emergency alert has been prepared. Please check your SMS app to send the message.',
        [
          {
            text: 'OK',
            onPress: () => {
              router.push({
                pathname: '/(online)/home',
                params: { 
                  emergencySent: 'true',
                  emergencyType: emergencyTypeId,
                  subType: subTypeId 
                }
              });
            }
          }
        ]
      );
    } else {
      // Fallback - show message to copy and send manually
      Alert.alert(
        'Cannot Open SMS',
        `Please manually send this message to ${targetNumber}:\n\n${smsMessage}`,
        [
          { text: 'Copy Message', onPress: () => setStringAsync(smsMessage) },
          { text: 'OK', onPress: () => {
            router.push({
              pathname: '/(online)/home',
              params: { 
                emergencySent: 'true',
                emergencyType: emergencyTypeId,
                subType: subTypeId 
              }
            });
          }}
        ]
      );
    }
  } catch (error) {
    console.error('Error opening SMS:', error);
    Alert.alert(
      'Error',
      `Failed to open SMS app. Please send this message manually to ${targetNumber}:\n\n${smsMessage}`
    );
  }
};

  const goHomeAfterSend = () => {
    router.push({
      pathname: '/(online)/home',
      params: {
        emergencySent: 'true',
        emergencyType: emergencyTypeId,
        subType: subTypeId,
      },
    });
  };

  // Online send. On failure the report stays on screen; the person picks SMS or tries again.
  const sendOnline = async () => {
    if (!sosLocation || sosLocation.kind === 'unavailable') return;
    setSendStatus({ kind: 'sending' });
    try {
      const apiType = getIncidentType(
        getBackendCodeForEmergency(emergencyTypeId, subTypeId),
      ).apiType;
      const result = await sendOnlineSOS({ type: apiType, fix: sosLocation, subType: subEmergencyType ? `${emergencyTypeId}.${subTypeId}` : undefined });
      if (result.ok) {
        setSendStatus({
          kind: 'sent',
          reference: result.response.incident_id,
          guardians: result.response.guardians_notified,
        });
      } else {
        setSendStatus({ kind: 'failed', failure: result.failure });
      }
    } catch (error) {
      console.error('Online SOS failed before sending:', error);
      setSendStatus({ kind: 'failed', failure: 'rejected' });
    }
  };

  const handleSendSOS = async () => {
    if (sendStatus.kind === 'sending' || sendStatus.kind === 'sent') return;
    if (!smsMessage || !currentLocation || !sosLocation || sosLocation.kind === 'unavailable') {
      // The SMS path shows the right message for a missing position or message.
      await sendViaSms();
      return;
    }
    if (await isInternetUsable()) {
      await sendOnline();
    } else {
      await sendViaSms();
    }
  };

  const handleCancel = () => {
    router.back();
  };

  const handleBack = () => {
    router.back();
  };

  const handleRefreshLocation = async () => {
    // GPS does not need internet, so refreshing works offline too.
    await loadLocation();
  };

  const emergency = getEmergencyDetails();

  // Banner text for the sent state: "SOS sent" until the server has answered, then its status.
  const statusView =
    sendStatus.kind === 'sent'
      ? describeSOSStatus(alertStatus, sendStatus.reference, sendStatus.guardians)
      : null;

  // After an online send the person gets one live screen: map, status line, minutes away and a call button.
  if (sendStatus.kind === 'sent') {
    const step = reporterStep(alertStatus);
    const pins = reporterPins(
      alertStatus,
      currentLocation ? { latitude: currentLocation.latitude, longitude: currentLocation.longitude } : null,
    );
    const guardianNow = alertStatus ? alertStatus.guardian : null;
    const onTheWay = step === 'on_the_way';
    const arrival =
      guardianNow && typeof guardianNow.estimated_arrival_min === 'number'
        ? `The guardian estimated about ${guardianNow.estimated_arrival_min} min.`
        : '';
    const detailLines = [
      onTheWay ? (routeSummary(alertStatus) || minutesAwayText(guardianNow ? guardianNow.minutes_away : null)) : '',
      onTheWay && !routeSummary(alertStatus) ? describeGuardianDistance(guardianNow).trim() : '',
      step === 'accepted' || onTheWay ? arrival : '',
      step === 'sent' && statusView ? statusView.text : '',
      locationLine(alertStatus),
      severityLine(alertStatus),
    ].filter((line) => line !== '');
    const kindText = `${emergencyType ? emergencyType.title : 'Emergency'}${subTypeId ? ` - ${getSubTypeDisplayName(emergencyTypeId, subTypeId)}` : ''}`;
    const emergencyNumber = getEmergencyNumber(emergencyTypeId);

    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={Colors.backgroundLight} />
        <ScrollView contentContainerStyle={styles.liveContent} showsVerticalScrollIndicator={false}>
          <Text style={styles.liveTitle}>{reporterStepLabel(step)}</Text>
          <Text style={styles.liveSub}>{kindText} - reference {sendStatus.reference}</Text>
          {pins.length > 0 && <IncidentMap pins={pins} height={320} route={reporterRoute(alertStatus)} />}
          {detailLines.map((line, index) => (
            <Text key={index} style={styles.liveDetail}>{line}</Text>
          ))}
          {onTheWay && (
            <Text style={styles.liveNote}>
              {reporterNote(alertStatus)}
            </Text>
          )}
          <TouchableOpacity
            style={styles.liveCallButton}
            onPress={() => {
              Linking.openURL(`tel:${emergencyNumber}`).catch(() =>
                Alert.alert('Could not start the call', `Call ${emergencyNumber} directly.`),
              );
            }}
          >
            <MaterialIcons name="call" size={20} color={Colors.white} />
            <Text style={styles.liveCallText}>Call {emergencyNumber}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={goHomeAfterSend} style={styles.sendResultButton}>
            <Text style={styles.sendResultButtonText}>Continue</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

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
            <View style={styles.networkStatus}>
              <MaterialIcons
                name={isOnline ? "wifi" : "wifi-off"}
                size={wp('4%')}
                color={isOnline ? "#10B981" : "#F59E0B"}
              />
              <Text style={[styles.networkStatusText, { color: isOnline ? "#10B981" : "#F59E0B" }]}>
                {isOnline ? 'Online' : 'Offline'}
              </Text>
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
            <View style={styles.networkStatus}>
              <MaterialIcons
                name={isOnline ? "wifi" : "wifi-off"}
                size={wp('4%')}
                color={isOnline ? "#10B981" : "#F59E0B"}
              />
              <Text style={[styles.networkStatusText, { color: isOnline ? "#10B981" : "#F59E0B" }]}>
                {isOnline ? 'Online' : 'Offline'}
              </Text>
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

        {locationUnavailable && (
          <View style={styles.locationBannerDanger}>
            <MaterialIcons name="location-off" size={wp('5%')} color={Colors.accentRed} />
            <View style={styles.locationBannerTextBox}>
              <Text style={styles.locationBannerTitle}>Location unavailable</Text>
              <Text style={styles.locationBannerText}>
                We could not read your GPS or find a saved position, and an alert without a position would not help responders. Turn on location and try again, or call {getEmergencyNumber(emergencyTypeId)} directly.
              </Text>
              <TouchableOpacity
                onPress={loadLocation}
                disabled={isLoading}
                style={styles.locationBannerButton}
              >
                <Text style={styles.locationBannerButtonText}>Try again</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {sosLocation &&
          sosLocation.kind !== 'unavailable' &&
          (sosLocation.kind !== 'fresh' || (sosLocation.accuracyM ?? 0) > 100) && (
          <View style={styles.locationBannerWarn}>
            <MaterialIcons name="warning" size={wp('5%')} color="#F59E0B" />
            <View style={styles.locationBannerTextBox}>
              <Text style={styles.locationBannerTitle}>Approximate location</Text>
              <Text style={styles.locationBannerText}>
                {sosLocation.kind !== 'fresh'
                  ? `This is your last known position (updated ${lastUpdated}), not where you are now. Your report will be flagged as inaccurate and responders will search a wider area.`
                  : `Your GPS accuracy is low (about ${Math.round(sosLocation.accuracyM ?? 0)} m). Your report will be flagged so responders search a wider area.`}
              </Text>
            </View>
          </View>
        )}

        {/* Location Information */}
        <View style={styles.locationContainer}>
          <View style={styles.locationHeader}>
            <Text style={styles.locationTitle}>Your Location</Text>
            <TouchableOpacity 
              onPress={handleRefreshLocation}
              disabled={isLoading}
              style={styles.refreshLocationButton}
            >
              <MaterialIcons
                name="refresh"
                size={wp('4%')}
                color={Colors.accentRed}
                style={isLoading ? styles.refreshSpinning : undefined}
              />
              <Text style={[styles.refreshText, { color: Colors.accentRed }]}>
                Refresh
              </Text>
            </TouchableOpacity>
          </View>
          
          <View style={styles.locationCard}>
            <View style={styles.locationTopRow}>
              <View style={styles.locationAddressContainer}>
                <MaterialIcons
                  name={showCoordinates ? "gps-fixed" : "location-on"}
                  size={wp('5%')}
                  color={showCoordinates ? "#F59E0B" : Colors.accentRed}
                  style={styles.locationIcon}
                />
                <View style={styles.locationTextContainer}>
                  <Text style={styles.locationArea}>
                    {isLoading ? 'Getting location...' : 
                     showCoordinates ? 'GPS Coordinates' : currentLocation?.area || 'Unknown Area'}
                  </Text>
                  <Text style={styles.locationAddress}>
                    {isLoading ? 'Please wait...' : 
                     showCoordinates ? 
                       `${currentLocation?.latitude.toFixed(6)}°, ${currentLocation?.longitude.toFixed(6)}°` : 
                       currentLocation?.address || 'Location unknown'}
                  </Text>
                </View>
              </View>
              <View style={[
                styles.accuracyBadge,
                { backgroundColor: locationAccuracy === 'High Accuracy' ? '#ECFDF5' : 
                                 locationAccuracy === 'Good' ? '#F0F9FF' :
                                 locationAccuracy === 'Approximate' ? '#FEFCE8' : '#FEF2F2' }
              ]}>
                <MaterialIcons
                  name={showCoordinates ? "warning" : "gps-fixed"}
                  size={wp('3.5%')}
                  color={showCoordinates ? "#F59E0B" : "#059669"}
                />
                <Text style={[
                  styles.accuracyText,
                  { color: showCoordinates ? "#F59E0B" : "#059669" }
                ]}>
                  {showCoordinates ? 'Coordinates' : locationAccuracy}
                </Text>
              </View>
            </View>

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
                <Text style={styles.coordinateValue}>
                  {isLoading ? '...' : currentLocation?.latitude.toFixed(6) || '27.6710'}°
                </Text>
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
                <Text style={styles.coordinateValue}>
                  {isLoading ? '...' : currentLocation?.longitude.toFixed(6) || '85.3240'}°
                </Text>
              </View>

              <View style={styles.coordinateDivider} />
              
              <View style={styles.coordinateRow}>
                <View style={styles.coordinateLabelContainer}>
                  <MaterialIcons
                    name="history"
                    size={wp('3.5%')}
                    color={Colors.neutral[500]}
                  />
                  <Text style={styles.coordinateLabel}>Last Updated</Text>
                </View>
                <Text style={styles.coordinateValue}>
                  {lastUpdated || 'Just now'}
                </Text>
              </View>
            </View>

            {showCoordinates && (
              <View style={styles.coordinatesWarning}>
                <MaterialIcons
                  name="info"
                  size={wp('4%')}
                  color="#F59E0B"
                />
                <Text style={styles.coordinatesWarningText}>
                  Showing GPS coordinates due to low location accuracy or significant distance from cached location
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* SMS Message Preview */}
        <View style={styles.smsContainer}>
          <Text style={styles.smsTitle}>SMS Message</Text>
          <View style={styles.smsCard}>
            <View style={styles.smsHeader}>
              <MaterialIcons
                name="sms"
                size={wp('4.5%')}
                color={Colors.neutral[500]}
              />
              <Text style={styles.smsHeaderText}>Emergency Alert</Text>
            </View>
            <View style={styles.smsMessageContainer}>
              <Text style={styles.smsMessageLabel}>Encoded Message:</Text>
              <View style={styles.smsMessageBox}>
                <Text style={styles.smsMessageText} selectable={true}>
                  {smsMessage || 'Generating emergency alert...'}
                </Text>
              </View>
              <Text style={styles.smsHint}>
                {canReachInternet
                  ? 'Your alert is sent to responders over the internet. If that fails, you can send it by SMS instead.'
                  : 'This message will be sent to emergency services via SMS. No internet required.'}
              </Text>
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
                <Text style={styles.dispatchDescription}>
                  {getEmergencyNumber(emergencyTypeId)} • Nearest authorities
                </Text>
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
                <Text style={styles.dispatchDescription}>
                  Community responders within 500m radius
                </Text>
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
            Your alert includes exact location coordinates and emergency type. 
            Response typically takes 2-5 minutes. Emergency services will receive this alert even without internet.
          </Text>
        </View>
      </ScrollView>

      {/* Bottom Action Area */}
      <View style={styles.bottomContainer}>
        {sendStatus.kind === 'failed' && (
          <View style={styles.sendResultFailed}>
            <Text style={styles.sendResultTitle}>Could not send over the internet</Text>
            <Text style={styles.sendResultText}>
              {describeFailure(sendStatus.failure)} Your report is kept. You can send it by SMS or try again.
            </Text>
            <View style={styles.sendResultRow}>
              <TouchableOpacity onPress={sendViaSms} style={styles.sendResultButton}>
                <Text style={styles.sendResultButtonText}>Send by SMS instead</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={sendOnline} style={styles.sendResultButtonAlt}>
                <Text style={styles.sendResultButtonAltText}>Try again</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Countdown Timer */}
        {countdown > 0 && (
          <View style={styles.countdownContainer}>
          </View>
        )}

        {/* SMS Send Button */}
        <TouchableOpacity
          style={[styles.sendSOSButton, countdown === 0 && styles.sendSOSButtonActive]}
          onPress={handleSendSOS}
          disabled={countdown > 0 || isLoading || !smsMessage || sendStatus.kind === 'sending'}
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
              {isLoading ? 'Preparing alert...' : 
               locationUnavailable ? 'LOCATION UNAVAILABLE' :
               sendStatus.kind === 'sending' ? 'SENDING...' :
               countdown > 0 ? `Review the details... (${countdown})` : (canReachInternet ? 'SEND SOS ALERT' : 'SEND SMS ALERT')}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={handleCancel}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  liveContent: { padding: 20, paddingBottom: 40 },
  liveTitle: { fontSize: 24, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  liveSub: { fontSize: 14, color: '#6B7280', marginBottom: 14 },
  liveDetail: { fontSize: 15, color: Colors.textPrimary, marginTop: 10 },
  liveNote: { fontSize: 12, color: '#6B7280', marginTop: 10 },
  liveCallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accentRed,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 20,
  },
  liveCallText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  sendResultSuccess: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
    borderWidth: 1,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('1.5%'),
  },
  sendResultFailed: {
    backgroundColor: '#FEF2F2',
    borderColor: Colors.accentRed,
    borderWidth: 1,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('1.5%'),
  },
  sendResultTitle: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  sendResultText: {
    fontSize: wp('3.3%'),
    color: Colors.textSecondary,
    lineHeight: wp('4.8%'),
  },
  sendResultRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp('3%'),
    marginTop: hp('1.2%'),
  },
  sendResultButton: {
    alignSelf: 'flex-start',
    marginTop: hp('1.2%'),
    backgroundColor: Colors.accentRed,
    borderRadius: wp('3%'),
    paddingVertical: hp('1%'),
    paddingHorizontal: wp('5%'),
  },
  sendResultButtonText: {
    color: Colors.white,
    fontSize: wp('3.4%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  sendResultButtonAlt: {
    alignSelf: 'flex-start',
    marginTop: hp('1.2%'),
    borderColor: Colors.accentRed,
    borderWidth: 1,
    borderRadius: wp('3%'),
    paddingVertical: hp('1%'),
    paddingHorizontal: wp('5%'),
  },
  sendResultButtonAltText: {
    color: Colors.accentRed,
    fontSize: wp('3.4%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  locationBannerDanger: {
    flexDirection: 'row',
    gap: wp('3%'),
    backgroundColor: '#FEF2F2',
    borderColor: Colors.accentRed,
    borderWidth: 1,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('2%'),
  },
  locationBannerWarn: {
    flexDirection: 'row',
    gap: wp('3%'),
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginBottom: hp('2%'),
  },
  locationBannerTextBox: {
    flex: 1,
  },
  locationBannerTitle: {
    fontSize: wp('3.6%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  locationBannerText: {
    fontSize: wp('3.3%'),
    color: Colors.textSecondary,
    lineHeight: wp('4.8%'),
  },
  locationBannerButton: {
    alignSelf: 'flex-start',
    marginTop: hp('1.2%'),
    backgroundColor: Colors.accentRed,
    borderRadius: wp('3%'),
    paddingVertical: hp('1%'),
    paddingHorizontal: wp('5%'),
  },
  locationBannerButtonText: {
    color: Colors.white,
    fontSize: wp('3.4%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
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
  networkStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('2.5%'),
    paddingVertical: hp('0.8%'),
    borderRadius: wp('2%'),
    gap: wp('1%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  networkStatusText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_600SemiBold',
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
  locationContainer: {
    marginBottom: hp('4%'),
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp('1.5%'),
  },
  locationTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  refreshLocationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.8%'),
    borderRadius: wp('2%'),
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    gap: wp('1%'),
  },
  refreshText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  refreshSpinning: {
    transform: [{ rotate: '360deg' }],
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
  locationTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: hp('3%'),
  },
  locationAddressContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: wp('2.5%'),
    flex: 1,
  },
  locationIcon: {
    marginTop: hp('0.3%'),
  },
  locationTextContainer: {
    flex: 1,
  },
  locationArea: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
    marginBottom: hp('0.3%'),
  },
  locationAddress: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    lineHeight: hp('2.5%'),
  },
  accuracyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('2.5%'),
    paddingVertical: hp('0.6%'),
    borderRadius: wp('2%'),
    gap: wp('1%'),
  },
  accuracyText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_600SemiBold',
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
  coordinatesWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEFCE8',
    borderRadius: wp('3%'),
    padding: wp('3%'),
    gap: wp('2%'),
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  coordinatesWarningText: {
    flex: 1,
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: '#92400E',
    lineHeight: hp('2.2%'),
  },
  smsContainer: {
    marginBottom: hp('4%'),
  },
  smsTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('1.5%'),
  },
  smsCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('5%'),
    padding: wp('5%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  smsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('2%'),
    gap: wp('2%'),
  },
  smsHeaderText: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
  },
  smsMessageContainer: {
    marginTop: hp('1%'),
  },
  smsMessageLabel: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[500],
    marginBottom: hp('1%'),
  },
  smsMessageBox: {
    backgroundColor: Colors.white,
    borderRadius: wp('3%'),
    padding: wp('4%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    marginBottom: hp('1%'),
  },
  smsMessageText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.textPrimary,
    lineHeight: hp('2.5%'),
  },
  smsHint: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    fontStyle: 'italic',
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1.5%'),
    gap: wp('1%'),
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
});

export default SOSPreviewScreen;