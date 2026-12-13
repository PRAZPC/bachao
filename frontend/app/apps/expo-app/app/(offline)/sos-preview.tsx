import { findHomeCategory, findHomeReport, homeProblems } from '../data/homeEmergencies';
// frontend/app/expo-apps/app/(offline)/sos-preview.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import ReporterTracking from '../../components/ReporterTracking';
import { smsStyles } from '../../components/reportScreenStyles';
import { AppBar, Button, Card, StatusChip } from '../../components/ui';
import SosSendControl from '../../components/SosSendControl';
import SmsReceiptPanel from '../../components/SmsReceiptPanel';
import { rememberSmsHandoff } from '../services/smsHandoffStorage';
import { colors } from '../config/theme';
import { setStringAsync } from 'expo-clipboard';
import { 
  getEmergencyTypeById,
  getSubEmergencyTypeById,
  getSubEmergencyTypes,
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
  const homeCategory = findHomeCategory(params.homeCategory);
  const emergencyTypeId = homeCategory?.type || (params.type as EmergencyTypeId) || 'medical';
  const [subTypeId, setSubTypeId] = useState(() =>
    typeof params.homeProblem === 'string' && homeCategory ? params.homeProblem :
      typeof params.subtype === 'string' ? params.subtype : '',
  );
  const [choosingDetails, setChoosingDetails] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<CachedLocation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [smsMessage, setSmsMessage] = useState('');
  const [smsHandoff, setSmsHandoff] = useState<{ body: string; receiver: string } | null>(null);
  const [receivedPacket, setReceivedPacket] = useState('');
  const [smsFeedback, setSmsFeedback] = useState('');
  const openingMessages = React.useRef(false);
  const sendAttempt = React.useRef(false);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [locationAccuracy, setLocationAccuracy] = useState<string>('Unknown');
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [sosLocation, setSosLocation] = useState<SOSLocation | null>(null);
  const locationUnavailable = sosLocation?.kind === 'unavailable';
  const { canReachInternet } = useNetworkStatus();
  const preferOnline = canReachInternet && params.delivery !== 'sms';
  const [sendStatus, setSendStatus] = useState<SendStatus>({ kind: 'idle' });
  // Get emergency type and sub-type details
  const emergencyType = getEmergencyTypeById(emergencyTypeId);
  const homeReport = findHomeReport(homeCategory?.key, subTypeId);
  const subEmergencyType = homeCategory ? undefined : getSubEmergencyTypeById(emergencyTypeId, subTypeId);
  const reportTitle = homeCategory?.title || emergencyType?.title || 'Emergency alert';
  const details = homeCategory ? homeReport?.problem?.title
    : subEmergencyType ? getSubTypeDisplayName(emergencyTypeId, subTypeId) : undefined;
  const reportCode = homeCategory?.code || getBackendCodeForEmergency(emergencyTypeId, subTypeId);
  const reportSubType = subEmergencyType ? emergencyTypeId + '.' + subTypeId : homeReport?.problem?.subType;
  const detailOptions = homeCategory
    ? homeProblems.filter(item => item.category === homeCategory.key).map(item => ({ id: item.key, title: item.title }))
    : getSubEmergencyTypes(emergencyTypeId);

  // Load location on component mount
  useEffect(() => {
    loadLocation();
  }, []);

  // Update SMS message when location is available
  useEffect(() => {
    if (currentLocation) {
      generateSMSMessage();
    }
  }, [currentLocation, reportCode, reportSubType]);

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
        reportCode,
      );
      
      const message = encodeSMS({
        type: backendType,
        subTypeKey: reportSubType,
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

  const chooseDetails = (id: string) => {
    if (id !== subTypeId) {
      // Wait for the updated packet before allowing another send.
      setSmsMessage('');
      setSendStatus({ kind: 'idle' });
      setSubTypeId(id);
    }
    setChoosingDetails(false);
  };

  const sendViaSms = () => {
    if (!smsMessage || !currentLocation) {
      Alert.alert(
        locationUnavailable ? 'Location unavailable' : 'Message unavailable',
        locationUnavailable
          ? `Turn on location and try again, or call ${getEmergencyNumber(emergencyTypeId)} directly.`
          : 'Try refreshing your location.',
      );
      return;
    }

    const receiver = getForwardingReceiver();
    if (!receiver) {
      Alert.alert(
        'SMS unavailable',
        `Call ${getEmergencyNumber(emergencyTypeId)} directly.`,
      );
      return;
    }

    setSmsFeedback('');
    setSmsHandoff({ body: smsMessage, receiver });
  };

  const openMessages = async () => {
    if (!smsHandoff || openingMessages.current) return;
    openingMessages.current = true;
    setSmsFeedback('');
    try {
      await rememberSmsHandoff(smsHandoff.body);
      const receiver = smsHandoff.receiver.replace(/\s+/g, '');
      const separator = Platform.OS === 'ios' ? '&' : '?';
      await Linking.openURL(`sms:${receiver}${separator}body=${encodeURIComponent(smsHandoff.body)}`);
      setSmsFeedback('Check Messages to confirm you tapped Send.');
    } catch {
      setSmsFeedback('Could not open Messages. Copy the message to send it manually.');
    } finally {
      openingMessages.current = false;
    }
  };

  const copySms = async () => {
    if (!smsHandoff) return;
    try {
      await rememberSmsHandoff(smsHandoff.body);
      const copied = await setStringAsync(smsHandoff.body);
      setSmsFeedback(copied ? 'Message copied.' : 'Could not copy the message.');
    } catch {
      setSmsFeedback('Could not copy the message.');
    }
  };

  const closeSmsHandoff = () => {
    setReceivedPacket('');
    setSmsHandoff(null);
    setSmsFeedback('');
  };

  const goHomeAfterSend = () => {
    router.replace({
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
        reportCode,
      ).apiType;
      const result = await sendOnlineSOS({ type: apiType, fix: sosLocation, subType: reportSubType });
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

  const runSendAttempt = async (retryOnline = false) => {
    if (sendAttempt.current || sendStatus.kind === 'sent') return;

    sendAttempt.current = true;
    setCheckingDelivery(true);
    try {
      if (!smsMessage || !currentLocation || !sosLocation || sosLocation.kind === 'unavailable') {
        sendViaSms();
        return;
      }

      if (retryOnline || await isInternetUsable()) {
        await sendOnline();
      } else {
        sendViaSms();
      }
    } catch {
      setSendStatus({ kind: 'failed', failure: 'unreachable' });
    } finally {
      sendAttempt.current = false;
      setCheckingDelivery(false);
    }
  };

  const handleBack = () => {
    router.back();
  };

  const handleRefreshLocation = async () => {
    // GPS does not need internet, so refreshing works offline too.
    await loadLocation();
  };

  if (smsHandoff) {
    const received = receivedPacket === smsHandoff.body;
    const emergencyNumber = getEmergencyNumber(emergencyTypeId);
    return (
      <SafeAreaView style={smsStyles.screen}>
        <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
        <AppBar title={received ? 'SMS report status' : 'Send by SMS'} onBack={closeSmsHandoff} />
        <ScrollView contentContainerStyle={smsStyles.content}>
          <View style={smsStyles.summary}>
            <Text style={smsStyles.title}>{reportTitle}</Text>
            <Text style={smsStyles.body}>
              {received ? 'Bachao received your SMS report.' :
                'Open Messages, then tap Send there to submit your report.'}
            </Text>
          </View>
          {!received && <Card>
            <View style={smsStyles.packet}>
              <Text style={smsStyles.body}>Recipient</Text>
              <Text selectable style={smsStyles.value}>{smsHandoff.receiver}</Text>
              <Text style={smsStyles.body}>Emergency message</Text>
              <Text selectable style={smsStyles.message}>{smsHandoff.body}</Text>
            </View>
          </Card>}
          <SmsReceiptPanel key={smsHandoff.body} packet={smsHandoff.body} online={!!canReachInternet} onReceiptChange={setReceivedPacket} />
          {!received && !!smsFeedback && (
            <Text accessibilityRole="alert" style={smsStyles.body}>{smsFeedback}</Text>
          )}
        </ScrollView>
        <View style={smsStyles.actions}>
          {!received && <Button label="Open Messages" onPress={openMessages} fullWidth />}
          {!received && <Button label="Copy message" variant="secondary" onPress={copySms} fullWidth />}
          <Button
            label={'Call ' + emergencyNumber}
            variant="ghost"
            onPress={() => {
              Linking.openURL('tel:' + emergencyNumber).catch(() =>
                Alert.alert('Could not start the call', 'Call ' + emergencyNumber + ' directly.'),
              );
            }}
            fullWidth
          />
        </View>
      </SafeAreaView>
    );
  }

  if (sendStatus.kind === 'sent') {
    const kindText = reportTitle + (details ? ' - ' + details : '');
    return (
      <ReporterTracking key={sendStatus.reference} reference={sendStatus.reference}
        guardians={sendStatus.guardians} kindText={kindText}
        emergencyNumber={getEmergencyNumber(emergencyTypeId)}
        fallbackLocation={currentLocation} onDone={goHomeAfterSend} />
    );
  }

  const approximate = sosLocation?.kind === 'last_known' ||
    (sosLocation?.kind === 'fresh' && (sosLocation.accuracyM ?? Infinity) > 100);
  const failure = sendStatus.kind === 'failed' ? sendStatus.failure : null;
  const sending = checkingDelivery || sendStatus.kind === 'sending';
  const readyToSend = !isLoading && !!smsMessage && !sending;
  const onlineControl = readyToSend && !choosingDetails ? (
    <SosSendControl
      key={JSON.stringify([emergencyTypeId, subTypeId, smsMessage])}
      onSend={() => runSendAttempt(!!failure)}
    />
  ) : (
    <Button
      label={sending ? 'Submitting SOS…' : 'Hold to send SOS'}
      variant="danger" disabled onPress={() => {}} fullWidth
    />
  );

  return (
    <SafeAreaView style={smsStyles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Review and send" onBack={sending ? undefined : handleBack} />
      <ScrollView contentContainerStyle={smsStyles.content}>
        <Card>
          <View style={smsStyles.packet}>
            <Text accessibilityRole="header" style={smsStyles.title}>
              {reportTitle}
            </Text>
            <Text style={smsStyles.body}>
              {details || 'Emergency type only'}
            </Text>
            <Button
              label={subTypeId ? 'Change details' : 'Add details (optional)'}
              variant="secondary"
              size="sm"
              onPress={() => setChoosingDetails(true)}
              disabled={sending}
            />
          </View>
        </Card>

        <Card>
          <View style={smsStyles.packet}>
            <Text accessibilityRole="header" style={smsStyles.value}>Location</Text>
            {isLoading ? (
              <Text style={smsStyles.body}>Finding your location...</Text>
            ) : locationUnavailable || !currentLocation ? (
              <Text accessibilityRole="alert" style={smsStyles.body}>
                Location unavailable. Try again or call emergency services directly.
              </Text>
            ) : (
              <>
                <Text style={smsStyles.body}>{currentLocation.address}</Text>
                <Text style={smsStyles.body}>
                  {showCoordinates
                    ? currentLocation.latitude.toFixed(5) + ', ' + currentLocation.longitude.toFixed(5)
                    : locationAccuracy}
                </Text>
                <Text style={smsStyles.body}>Updated {lastUpdated}</Text>
                {approximate && (
                  <Text accessibilityRole="alert" style={smsStyles.body}>
                    This position may be inaccurate. Responders may need to search a wider area.
                  </Text>
                )}
              </>
            )}
            <Button
              label={locationUnavailable ? 'Try again' : 'Refresh location'}
              variant="ghost"
              size="sm"
              onPress={handleRefreshLocation}
              disabled={isLoading || sending}
            />
          </View>
        </Card>

        {failure && (
          <Card>
            <View style={smsStyles.packet}>
              <StatusChip label="Online send failed" tone="danger" />
              <Text accessibilityRole="alert" style={smsStyles.body}>
                {describeFailure(failure)}
              </Text>
            </View>
          </Card>
        )}
      </ScrollView>

      <View style={smsStyles.actions}>
        {failure ? (
          <>
            {preferOnline && onlineControl}
            <Button label="Send by SMS" variant="secondary" onPress={sendViaSms} disabled={!readyToSend} fullWidth />
          </>
        ) : (
          <>
            <Text style={smsStyles.body}>
              {preferOnline ? 'Delivery: in-app alert' : 'Delivery: send from Messages'}
            </Text>
            {preferOnline ? onlineControl : (
              <Button label="Continue to SMS" onPress={sendViaSms} disabled={!readyToSend} fullWidth />
            )}
          </>
        )}
        {locationUnavailable && (
          <Button
            label={'Call ' + getEmergencyNumber(emergencyTypeId)}
            variant="secondary"
            onPress={() => {
              const number = getEmergencyNumber(emergencyTypeId);
              Linking.openURL('tel:' + number).catch(() =>
                Alert.alert('Could not start the call', 'Call ' + number + ' directly.'),
              );
            }}
            fullWidth
          />
        )}
      </View>
        <Modal
          visible={choosingDetails}
          animationType="slide"
          onRequestClose={() => setChoosingDetails(false)}
        >
          <SafeAreaView style={smsStyles.screen}>
            <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
            <AppBar title="Emergency details" onBack={() => setChoosingDetails(false)} />
            <ScrollView contentContainerStyle={smsStyles.content}>
              <Text style={smsStyles.body}>
                Choose a detail that describes what happened, or continue with the emergency type only.
              </Text>
              {detailOptions.map((detail) => (
                <Button
                  key={detail.id}
                  label={detail.title}
                  variant={detail.id === subTypeId ? 'primary' : 'secondary'}
                  onPress={() => chooseDetails(detail.id)}
                  fullWidth
                />
              ))}
            </ScrollView>
            <View style={smsStyles.actions}>
              <Button
                label={subTypeId ? 'Remove details' : 'Continue without details'}
                onPress={() => chooseDetails('')}
                fullWidth
              />
            </View>
          </SafeAreaView>
        </Modal>
    </SafeAreaView>
  );
};

export default SOSPreviewScreen;