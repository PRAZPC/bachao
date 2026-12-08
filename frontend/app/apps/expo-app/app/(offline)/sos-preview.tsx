// frontend/app/expo-apps/app/(offline)/sos-preview.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, StatusChip } from '../../components/ui';
import SosSendControl from '../../components/SosSendControl';
import SmsReceiptPanel from '../../components/SmsReceiptPanel';
import { rememberSmsHandoff } from '../services/smsHandoffStorage';
import { colors, fonts, spacing, typography } from '../config/theme';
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
  const [subTypeId, setSubTypeId] = useState(() =>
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
  const [sendStatus, setSendStatus] = useState<SendStatus>({ kind: 'idle' });
  // What the server last said about the sent alert (null until the first check works).
  const [alertStatus, setAlertStatus] = useState<SOSStatusResponse | null>(null);
  const [confirmedClosure, setConfirmedClosure] = useState<'resolved' | 'cancelled' | null>(null);
  const [confirmingSafe, setConfirmingSafe] = useState(false);
  const [closingReport, setClosingReport] = useState(false);
  const [closeError, setCloseError] = useState('');
  const closeInFlight = React.useRef(false);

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
    if (!sentReference || confirmedClosure) return undefined;
    setAlertStatus(null);
    return startSOSStatusPolling({
      reference: sentReference,
      fetchStatus: (reference) => SOSService.getStatus(reference),
      onStatus: setAlertStatus,
    });
  }, [sentReference, confirmedClosure]);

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

  const markSafe = async (reference: string) => {
    if (closeInFlight.current) return;
    closeInFlight.current = true;
    setClosingReport(true);
    setCloseError('');
    try {
      const result = await SOSService.markSafe(reference);
      const status = result.status.toLowerCase();
      if (result.reference !== reference || (status !== 'resolved' && status !== 'cancelled')) {
        throw new Error('Unexpected close response');
      }
      setConfirmedClosure(status);
      setConfirmingSafe(false);
    } catch {
      setCloseError('We couldn’t confirm that your report closed. Check your connection and try again.');
    } finally {
      closeInFlight.current = false;
      setClosingReport(false);
    }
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
            <Text style={smsStyles.title}>{emergencyType?.title ?? 'Emergency alert'}</Text>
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

  // Banner text for the sent state: "SOS sent" until the server has answered, then its status.
  const statusView =
    sendStatus.kind === 'sent'
      ? describeSOSStatus(alertStatus, sendStatus.reference, sendStatus.guardians)
      : null;

  // After an online send the person gets one live screen: map, status line, minutes away and a call button.
  if (sendStatus.kind === 'sent') {
    const step = confirmedClosure ?? reporterStep(alertStatus);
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
    const reportFinished = step === 'resolved' || step === 'cancelled';
    const milestones = [
      { id: 'sent', label: 'Alert sent' },
      { id: 'accepted', label: 'Guardian accepted' },
      { id: 'on_the_way', label: 'Guardian on the way' },
      { id: 'arrived', label: 'Guardian arrived' },
    ];
    const activeMilestone = milestones.findIndex((milestone) => milestone.id === step);
    const callEmergencyNumber = () => {
      Linking.openURL('tel:' + emergencyNumber).catch(() =>
        Alert.alert('Could not start the call', 'Call ' + emergencyNumber + ' directly.'),
      );
    };

    return (
      <SafeAreaView style={smsStyles.screen}>
        <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
        <AppBar title={reportFinished ? 'Report status' : 'Track your report'} />
        <ScrollView contentContainerStyle={smsStyles.content}>
          <View style={smsStyles.summary}>
            <StatusChip
              label={reportFinished ? 'Report closed' : 'SOS submitted'}
              tone={step === 'resolved' ? 'ok' : reportFinished ? 'neutral' : 'info'}
            />
            <Text accessibilityRole="header" style={smsStyles.title}>
              {confirmedClosure === 'resolved' ? 'You’re marked safe' : reporterStepLabel(step)}
            </Text>
            <Text style={smsStyles.body}>{kindText}</Text>
            <Text selectable style={smsStyles.body}>
              Reference {sendStatus.reference}
            </Text>
          </View>

          {reportFinished ? (
            <Card>
              <Text style={smsStyles.body}>
                {step === 'resolved'
                  ? 'This report is resolved. If you need help again, start a new report.'
                  : 'This report was cancelled. If you still need help, start a new report.'}
              </Text>
            </Card>
          ) : (
            <>
              {pins.length > 0 && (
                <Card flush>
                  <IncidentMap pins={pins} height={280} route={reporterRoute(alertStatus)} />
                </Card>
              )}
              <Card>
                <View style={smsStyles.packet}>
                  <Text accessibilityRole="header" style={smsStyles.value}>Response progress</Text>
                  {milestones.map((milestone, index) => (
                    <Text
                      key={milestone.id}
                      style={index === activeMilestone ? smsStyles.value : smsStyles.body}
                    >
                      {index < activeMilestone ? 'Passed: ' : index === activeMilestone ? 'Current: ' : 'Pending: '}
                      {milestone.label}
                    </Text>
                  ))}
                  {detailLines.map((line, index) => (
                    <Text key={index} style={smsStyles.body}>{line}</Text>
                  ))}
                  {onTheWay && <Text style={smsStyles.body}>{reporterNote(alertStatus)}</Text>}
                </View>
              </Card>
            </>
          )}
        </ScrollView>
        <View style={smsStyles.actions}>
          {reportFinished ? (
            <Button label="Done" onPress={goHomeAfterSend} fullWidth />
          ) : (
            <>
              {confirmingSafe ? (
                <>
                  <Text style={smsStyles.body}>
                    Closing this report ends the active response. Only confirm if you no longer need help.
                  </Text>
                  {!!closeError && (
                    <Text accessibilityRole="alert" style={smsStyles.body}>{closeError}</Text>
                  )}
                  <Button
                    label={closingReport ? 'Closing report...' : 'Confirm I’m safe'}
                    onPress={() => markSafe(sendStatus.reference)}
                    disabled={closingReport}
                    fullWidth
                  />
                  <Button
                    label="Keep tracking"
                    variant="secondary"
                    onPress={() => {
                      setConfirmingSafe(false);
                      setCloseError('');
                    }}
                    disabled={closingReport}
                    fullWidth
                  />
                </>
              ) : (
                <Button label="I’m safe now" onPress={() => setConfirmingSafe(true)} fullWidth />
              )}
              <Button
                label={'Call ' + emergencyNumber}
                variant="ghost"
                onPress={callEmergencyNumber}
                fullWidth
              />
            </>
          )}
        </View>
      </SafeAreaView>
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
              {emergencyType?.title ?? 'Emergency alert'}
            </Text>
            <Text style={smsStyles.body}>
              {subTypeId ? getSubTypeDisplayName(emergencyTypeId, subTypeId) : 'Emergency type only'}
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
            {canReachInternet && onlineControl}
            <Button label="Send by SMS" variant="secondary" onPress={sendViaSms} disabled={!readyToSend} fullWidth />
          </>
        ) : (
          <>
            <Text style={smsStyles.body}>
              {canReachInternet ? 'Delivery: in-app alert' : 'Delivery: send from Messages'}
            </Text>
            {canReachInternet ? onlineControl : (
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
              {getSubEmergencyTypes(emergencyTypeId).map((detail) => (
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

const smsStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { gap: spacing.lg, padding: spacing.lg },
  summary: { alignItems: 'flex-start', gap: spacing.sm },
  title: { ...typography.titleLarge, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
  packet: { gap: spacing.sm },
  value: { ...typography.body, fontFamily: fonts.semibold, color: colors.text },
  message: {
    ...typography.body,
    color: colors.text,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  actions: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface1,
  },
});

export default SOSPreviewScreen;