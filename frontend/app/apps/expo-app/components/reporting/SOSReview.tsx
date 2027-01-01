import { locationAccuracyText } from '../../app/services/devicePosition';
import { findHomeCategory, findHomeReport, homeProblems } from '../../app/data/homeEmergencies';

import React, { useCallback, useState, useEffect } from 'react';
import {
  View,
  Text,
  AppState,
  BackHandler,
  Keyboard,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Platform,
  Alert,
  Linking,
  Modal,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import * as SMS from 'expo-sms';
import { smsDraftRecipients } from '../../app/utils/smsReceiver';

import { ReviewAndSendPanel } from './ReviewAndSendPanel';
import { SmsDraftPanel, type SmsDraftStage } from './SmsDraftPanel';
import { HomeIcon } from '../home/HomeIcon';
import ReporterTracking, { type ReporterTrack } from '../ReporterTracking';
import { smsStyles } from '../reportScreenStyles';
import { AppBar, Button, Card, StatusChip } from '../ui';
import SosSendControl from '../SosSendControl';
import SmsReceiptPanel from '../SmsReceiptPanel';
import { SOSService, type DispatchPreview } from '../../app/services/api/sos.service';
import { keepGuestReview, type GuestReviewDraft } from '../../app/services/guestReviewDraft';
import { smsFallbackEnabled } from '../../app/services/smsFallbackPreference';
import { rememberSmsHandoff, updateSmsHandoff } from '../../app/services/smsHandoffStorage';
import { entryColors, entryFonts } from '../../app/config/entryTheme';
import { colors } from '../../app/config/theme';
import { setStringAsync } from 'expo-clipboard';
import {
  getEmergencyTypeById,
  getSubEmergencyTypeById,
  getSubEmergencyTypes,
  getSubTypeDisplayName,
  getEmergencyNumber,
  getBackendCodeForEmergency,
  type EmergencyTypeId
} from '../../app/data/emergencyData';
import {
  encodeSMS,
  getIncidentType,
  getForwardingReceiver
} from '../../app/utils/smsEncoder';
import {
  LocationService,
  needsLocationReview,
  type CachedLocation,
  type SOSFix,
  type SOSLocation,
} from '../../app/services/locationService';
import { coordinatesText } from '../../app/services/placeName';
import { usePositionLabel } from '../../app/hooks/usePositionLabel';
import { useNetworkStatus } from '../../app/hooks/useNetworkStatus';
import {
  isInternetUsable,
  sendOnlineSOS,
  type OnlineSOSFailure,
} from '../../app/services/sosDelivery';

const syntheticLocation = __DEV__ && process.env.EXPO_PUBLIC_BACHAO_LOCAL_SMOKE === '1';
const localDraft = syntheticLocation || (__DEV__ && process.env.EXPO_PUBLIC_BACHAO_LOCAL_SMS_DRAFT === '1');
const confirmationPositionMaxAge = 5000;

function readReportFix(force = false, maxAge?: number): Promise<SOSLocation> {
  if (!syntheticLocation) return LocationService.getLocationForSOS(force, maxAge);
  return Promise.resolve({ kind: 'fresh', latitude: 27.7, longitude: 85.3, accuracyM: 25, timestamp: Date.now() });
}

function asReviewLocation(fix: SOSFix): CachedLocation {
  return {
    latitude: fix.latitude,
    longitude: fix.longitude,
    address: syntheticLocation ? 'Synthetic test position' : coordinatesText(fix.latitude, fix.longitude),
    city: '',
    area: fix.kind === 'fresh' ? 'Current Location' : 'Last Known Location',
    timestamp: fix.timestamp,
    accuracy: fix.accuracyM,
  };
}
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

type ReviewParams = Record<string, string | string[] | undefined>;
type HomeReview = {
  bottom: number;
  offline: boolean;
  onHeightChange: (height: number) => void;
  onBack: () => void;
  onChange: () => void;
  onBusyChange?: (busy: boolean) => void;
  onTrack?: (report: ReporterTrack) => void;
};

export function SOSReview({ params, home, restoredDraft, allowOnline = false, guest = false }: {
  params: ReviewParams; home?: HomeReview; restoredDraft?: GuestReviewDraft; allowOnline?: boolean; guest?: boolean;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const homeCategory = findHomeCategory(params.homeCategory);
  const legacyType = typeof params.type === 'string' ? params.type as EmergencyTypeId : undefined;
  const emergencyTypeId = legacyType ?? homeCategory?.type ?? 'medical';
  const [subTypeId, setSubTypeId] = useState(() =>
    typeof params.homeProblem === 'string' && homeCategory ? params.homeProblem :
      typeof params.subtype === 'string' ? params.subtype : '',
  );
  const [choosingDetails, setChoosingDetails] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<CachedLocation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [smsMessage, setSmsMessage] = useState('');
  const [smsHandoff, setSmsHandoff] = useState<{ body: string; recipients: string[] } | null>(null);
  const [receivedPacket, setReceivedPacket] = useState('');
  const [smsFeedback, setSmsFeedback] = useState('');
  const [smsStage, setSmsStage] = useState<SmsDraftStage>('prepared');
  const [note, setNote] = useState(restoredDraft?.note ?? '');
  const [selectedDetails, setSelectedDetails] = useState<string[]>(restoredDraft?.details ?? []);
  const description = [...selectedDetails, note.trim()].filter(Boolean).join(' · ');
  const openingMessages = React.useRef(false);
  const sendAttempt = React.useRef(false);
  const reviewGeneration = React.useRef(0);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [locationChanged, setLocationChanged] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [locationAccuracy, setLocationAccuracy] = useState<string>('Unknown');
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [sosLocation, setSosLocation] = useState<SOSLocation | null>(null);
  const locationUnavailable = sosLocation?.kind === 'unavailable';
  const { canReachInternet } = useNetworkStatus();
  const preferOnline = !guest && (!!home || allowOnline) && canReachInternet && params.delivery !== 'sms' && !home?.offline;
  const smsRecipients = smsDraftRecipients(getForwardingReceiver(), localDraft);
  const emergencyNumber = getEmergencyNumber(emergencyTypeId);
  const [sendStatus, setSendStatus] = useState<SendStatus>({ kind: 'idle' });
  // Get emergency type and sub-type details
  const emergencyType = getEmergencyTypeById(emergencyTypeId);
  const homeReport = findHomeReport(homeCategory?.key, subTypeId);
  const subEmergencyType = homeCategory && !legacyType ? undefined : getSubEmergencyTypeById(emergencyTypeId, subTypeId);
  const reportTitle = (legacyType && emergencyType?.title) || homeCategory?.title || emergencyType?.title || 'Emergency alert';
  const details = homeCategory && !legacyType ? homeReport?.problem?.title
    : subEmergencyType ? getSubTypeDisplayName(emergencyTypeId, subTypeId) : undefined;
  const reportCode = legacyType || !homeCategory ? getBackendCodeForEmergency(emergencyTypeId, subTypeId) : homeCategory.code;
  const reportSubType = subEmergencyType ? emergencyTypeId + '.' + subTypeId : homeReport?.problem?.subType;
  const detailOptions = homeCategory
    ? homeProblems.filter(item => item.category === homeCategory.key).map(item => ({ id: item.key, title: item.title }))
    : getSubEmergencyTypes(emergencyTypeId);

  const [preview, setPreview] = useState<{ key: string; value: DispatchPreview | null } | null>(null);
  const previewType = getIncidentType(reportCode).apiType;
  const previewKey = sosLocation && sosLocation.kind !== 'unavailable'
    ? JSON.stringify([previewType, sosLocation.latitude, sosLocation.longitude]) : '';

  const shouldPreview = !!home && !!preferOnline;
  useEffect(() => {
    if (!shouldPreview || !sosLocation || sosLocation.kind === 'unavailable') return;
    let current = true;
    void SOSService.getDispatchPreview(previewType, sosLocation)
      .then(value => { if (current) setPreview({ key: previewKey, value }); })
      .catch(() => { if (current) setPreview({ key: previewKey, value: null }); });
    return () => { current = false; };
  }, [shouldPreview, previewKey, previewType, sosLocation]);

  const locationLabel = usePositionLabel(syntheticLocation ? null : currentLocation);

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

  const applyLocation = (result: SOSLocation) => {
    setSosLocation(result);
    if (result.kind === 'unavailable') {
      setCurrentLocation(null);
      setSmsMessage('');
      return;
    }
    const location = asReviewLocation(result);
    setCurrentLocation(location);
    updateLocationDisplay(location);
    updateLastUpdatedText(location.timestamp);
  };

  const loadLocation = async (force = false) => {
    setIsLoading(true);
    setLocationChanged(false);
    try {
      applyLocation(await readReportFix(force));
    } catch (error) {
      console.error('Error loading location:', error);
      applyLocation({ kind: 'unavailable' });
    } finally {
      setIsLoading(false);
    }
  };

  const updateLocationDisplay = (location: CachedLocation) => {
    const displayInfo = LocationService.getLocationDisplay(location);
    setShowCoordinates(displayInfo.showCoordinates);
    setLocationAccuracy(locationAccuracyText(location.accuracy));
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

  const encodeLocation = (point: Pick<SOSFix, 'latitude' | 'longitude'>) => encodeSMS({
    type: getIncidentType(reportCode).encoderType,
    subTypeKey: reportSubType,
    latitude: point.latitude,
    longitude: point.longitude,
  });

  const generateSMSMessage = () => {
    if (!currentLocation) return;
    try {
      setSmsMessage(encodeLocation(currentLocation));
    } catch (error) {
      console.error('Error generating SMS:', error);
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

  const prepareSms = (fix: SOSFix) => {
    if (!smsRecipients) return;
    Keyboard.dismiss();
    setSmsFeedback('');
    setSmsStage('prepared');
    setSmsHandoff({ body: encodeLocation(fix), recipients: smsRecipients });
  };

  const callEmergency = () => {
    if (localDraft) return;
    Linking.openURL('tel:' + emergencyNumber).catch(() =>
      Alert.alert('Could not start the call', 'Call ' + emergencyNumber + ' directly.'),
    );
  };

  const openMessages = async () => {
    if (!smsHandoff || openingMessages.current) return;
    openingMessages.current = true;
    setSmsFeedback('');
    try {
      if (Platform.OS === 'web' || !await SMS.isAvailableAsync()) {
        setSmsFeedback('Messages is unavailable here. You can copy the draft.');
        return;
      }
      if (!localDraft) await rememberSmsHandoff(smsHandoff.body);
      const { result } = await SMS.sendSMSAsync(smsHandoff.recipients, smsHandoff.body);
      if (localDraft) {
        setSmsStage('unsent');
        setSmsFeedback('Local draft returned from Messages.');
      } else {
        if (result === 'cancelled') await updateSmsHandoff(smsHandoff.body, 'unsent');
        setSmsStage(result === 'cancelled' ? 'unsent' : 'waiting');
      }
    } catch {
      setSmsFeedback(localDraft ? 'This device could not open a recipient-free draft.'
        : 'Could not open Messages. Copy the message to send it manually.');
    } finally {
      openingMessages.current = false;
    }
  };

  const copySms = async () => {
    if (!smsHandoff) return;
    try {
      if (!localDraft) await rememberSmsHandoff(smsHandoff.body);
      const copied = await setStringAsync(smsHandoff.body);
      setSmsFeedback(copied ? 'Message copied.' : 'Could not copy the message.');
    } catch {
      setSmsFeedback('Could not copy the message.');
    }
  };

  const closeSmsHandoff = useCallback(() => {
    setReceivedPacket('');
    setSmsHandoff(null);
    setSmsFeedback('');
    setSmsStage('prepared');
  }, []);
  const closeHomeReview = home?.onBack;
  const setHomeBusy = home?.onBusyChange;

  useEffect(() => {
    setHomeBusy?.(checkingDelivery || sendStatus.kind === 'sending');
    return () => setHomeBusy?.(false);
  }, [checkingDelivery, sendStatus.kind, setHomeBusy]);

  useFocusEffect(useCallback(() => {
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'active') reviewGeneration.current += 1;
    });
    return () => {
      reviewGeneration.current += 1;
      appState.remove();
    };
  }, []));

  useFocusEffect(useCallback(() => {
    if (!closeHomeReview) return;
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sendAttempt.current || sendStatus.kind === 'sent') return true;
      if (smsStage !== 'prepared') setSmsStage('prepared');
      else if (smsHandoff) closeSmsHandoff();
      else closeHomeReview();
      return true;
    });
    return () => subscription.remove();
  }, [closeHomeReview, closeSmsHandoff, sendStatus.kind, smsHandoff, smsStage]));

  const goHomeAfterSend = () => {
    if (closeHomeReview) { closeHomeReview(); return; }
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
  const sendOnline = async (fix: SOSFix) => {
    setSendStatus({ kind: 'sending' });
    try {
      const apiType = getIncidentType(
        reportCode,
      ).apiType;
      const result = await sendOnlineSOS({ type: apiType, fix, subType: reportSubType, description });
      if (result.ok) {
        if (home?.onTrack) {
          home.onTrack({
            reference: result.response.incident_id,
            guardians: result.response.guardians_notified,
            kindText: details || reportTitle,
            emergencyNumber,
            fallbackLocation: asReviewLocation(fix),
          });
          return;
        }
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

  const runSendAttempt = async (delivery: 'online' | 'sms', retryOnline = false) => {
    if (sendAttempt.current || sendStatus.kind === 'sent' ||
      !sosLocation || sosLocation.kind === 'unavailable') return;

    const generation = reviewGeneration.current;
    const stillReviewing = () => reviewGeneration.current === generation &&
      (Platform.OS === 'web' ? document.visibilityState !== 'hidden' : AppState.currentState === 'active');
    sendAttempt.current = true;
    setCheckingDelivery(true);
    setLocationChanged(false);
    try {
      const fix = await readReportFix(false, confirmationPositionMaxAge);
      if (!stillReviewing()) return;
      if (fix.kind === 'unavailable' || needsLocationReview(sosLocation, fix)) {
        applyLocation(fix);
        setLocationChanged(fix.kind !== 'unavailable');
        setSendStatus({ kind: 'idle' });
        return;
      }

      const online = delivery === 'online' && (retryOnline || await isInternetUsable());
      const useSms = !online && !!smsRecipients && (delivery === 'sms' || await smsFallbackEnabled());
      if (!stillReviewing()) return;
      applyLocation(fix);
      if (online) await sendOnline(fix);
      else if (useSms) prepareSms(fix);
      else setSendStatus({ kind: 'failed', failure: 'unreachable' });
    } catch {
      setSendStatus({ kind: 'failed', failure: 'unreachable' });
    } finally {
      sendAttempt.current = false;
      setCheckingDelivery(false);
    }
  };
  const sendViaSms = () => { void runSendAttempt('sms'); };

  const handleBack = () => {
    router.back();
  };

  const handleRefreshLocation = async () => {
    // GPS does not need internet, so refreshing works offline too.
    await loadLocation(true);
  };

  if (smsHandoff && home) {
    const accuracy = sosLocation && sosLocation.kind !== 'unavailable' ? sosLocation.accuracyM : null;
    const location = currentLocation
      ? [
          locationLabel ?? currentLocation.address,
          sosLocation?.kind === 'last_known' ? 'Last known · ' + lastUpdated : null,
          locationAccuracyText(accuracy),
        ].filter(Boolean).join(' · ')
      : 'Location included in the message';
    return (
      <SmsDraftPanel bottom={home.bottom} recipient={smsHandoff.recipients[0]} localDraft={localDraft} title={details || reportTitle}
        location={location} message={smsHandoff.body} stage={smsStage} feedback={smsFeedback}
        onBack={smsStage !== 'prepared' ? () => setSmsStage('prepared') : closeSmsHandoff}
        onOpen={openMessages} onCopy={copySms}
        onNotSent={() => {
          setSmsStage('unsent');
          if (!localDraft) void updateSmsHandoff(smsHandoff.body, 'unsent');
        }} onSent={() => {
          if (localDraft) home.onBack();
          else void updateSmsHandoff(smsHandoff.body, 'reported-sent').then(home.onBack);
        }} />
    );
  }

  if (smsHandoff) {
    const received = receivedPacket === smsHandoff.body;
    return (
      <SafeAreaView style={smsStyles.screen}>
        <StatusBar barStyle="light-content" />
        <AppBar title={received ? 'SMS report status' : 'Send by SMS'} onBack={closeSmsHandoff} />
        <ScrollView contentContainerStyle={smsStyles.content}>
          <View style={smsStyles.summary}>
            <Text style={smsStyles.title}>{reportTitle}</Text>
            <Text style={smsStyles.body}>
              {received ? 'Bachao received your SMS report.' :
                localDraft ? 'Open Messages, inspect the draft, then cancel it without adding a recipient.'
                  : 'Open Messages, then tap Send there to submit your report.'}
            </Text>
          </View>
          {!received && <Card>
            <View style={smsStyles.packet}>
              <Text style={smsStyles.body}>Recipient</Text>
              <Text selectable style={smsStyles.value}>{smsHandoff.recipients[0] || 'No recipient (local test)'}</Text>
              <Text style={smsStyles.body}>Emergency message</Text>
              <Text selectable style={smsStyles.message}>{smsHandoff.body}</Text>
            </View>
          </Card>}
          {!localDraft && <SmsReceiptPanel key={smsHandoff.body} packet={smsHandoff.body} online={!!canReachInternet} onReceiptChange={setReceivedPacket} />}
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
            onPress={callEmergency}
            fullWidth
          />
        </View>
      </SafeAreaView>
    );
  }

  if (sendStatus.kind === 'sent') {
    const kindText = reportTitle + (details ? ' - ' + details : '');
    const tracking = <ReporterTracking key={sendStatus.reference} reference={sendStatus.reference}
      guardians={sendStatus.guardians} kindText={kindText}
      emergencyNumber={emergencyNumber} fallbackLocation={currentLocation} onDone={goHomeAfterSend} />;
    return tracking;
  }

  const approximate = sosLocation?.kind === 'last_known' ||
    (sosLocation?.kind === 'fresh' && (sosLocation.accuracyM ?? Infinity) > 100);
  const failure = sendStatus.kind === 'failed' ? sendStatus.failure : null;
  const showSmsOption = !preferOnline || !!failure;
  const sending = checkingDelivery || sendStatus.kind === 'sending';
  const sendingLabel = sendStatus.kind === 'sending' ? 'Submitting SOS…' : 'Checking location…';
  const changedNotice = locationChanged ? (
    <Text accessibilityRole="alert" style={home ? styles.reviewHint : smsStyles.body}>
      {sosLocation?.kind === 'last_known' ? 'Review the last known location before continuing.'
        : 'Your location changed. Review it before continuing.'}
    </Text>
  ) : null;
  const readyToSend = !isLoading && !!smsMessage && !sending;
  const onlineControl = readyToSend && !choosingDetails ? (
    <SosSendControl
      key={JSON.stringify([emergencyTypeId, subTypeId, smsMessage])}
      onSend={() => runSendAttempt('online', !!failure)}
    />
  ) : (
    <Button
      label={sending ? sendingLabel : 'Hold to send SOS'}
      variant="danger" disabled onPress={() => {}} fullWidth
    />
  );

  if (home && homeCategory) {
    const accuracy = sosLocation && sosLocation.kind !== 'unavailable' ? sosLocation.accuracyM : null;
    const location = {
      caption: 'Location',
      value: isLoading ? 'Finding location' : locationLabel || currentLocation?.address || 'Location unavailable',
      detail: currentLocation
        ? [sosLocation?.kind === 'last_known' ? 'Last known · ' + lastUpdated : null,
          locationAccuracyText(accuracy, 'Within ')].filter(Boolean).join(' · ')
        : 'Use your current position',
    };
    const near = preview?.key === previewKey ? preview.value : null;
    const reply = near?.estimated_reply_min;
    const guardianValue = near ? near.guardians_nearby + ' nearby'
      : previewKey && preview?.key !== previewKey ? 'Checking nearby' : 'Unavailable';
    const guardianDetail = reply != null ? 'Est. reply in ' + reply + ' min'
      : near?.guardians_nearby === 0 ? 'None within ' + near.radius_km + ' km' : 'Reply estimate unavailable';
    const delivery = preferOnline
      ? { caption: 'Guardians', value: guardianValue, detail: guardianDetail }
      : { caption: 'Sending by', value: 'SMS', detail: smsRecipients ? (localDraft ? 'Local draft' : 'You tap Send') : 'SMS reporting unavailable' };
    const hold = preferOnline || !!smsRecipients;
    return (
      <ReviewAndSendPanel bottom={home.bottom} onHeightChange={home.onHeightChange} title={details || reportTitle}
        category={homeCategory.key} image={homeReport?.problem?.image ?? homeCategory.image}
        note={note} selected={selectedDetails} location={location} delivery={delivery} busy={sending}
        onBack={home.onBack} onChange={home.onChange} onNote={setNote}
        onToggle={value => setSelectedDetails(items => items.includes(value) ? items.filter(item => item !== value) : [...items, value])}>
        {guest && <View style={styles.guestPrompt}>
          <Text style={styles.reviewHint}>Sign in to follow responders. Your draft stays here.</Text>
          <Button label="Sign in and keep draft" variant="secondary" disabled={sending} onPress={() => {
            Keyboard.dismiss();
            const resumeGuestDraft = keepGuestReview({ category: homeCategory.key, problem: homeReport?.problem?.key,
              note, details: selectedDetails });
            router.push({ pathname: '/(auth)/sign-up', params: { resumeGuestDraft } });
          }} />
        </View>}
        {changedNotice}
        {failure && <Text accessibilityRole="alert" style={styles.reviewHint}>{describeFailure(failure)}</Text>}
        {!preferOnline && !!description && (
          <Text style={styles.reviewHint}>The SMS includes the emergency type, problem, and location. Details above are shared with online reports.</Text>
        )}
        {hold && (readyToSend ? (
          <SosSendControl key={JSON.stringify([preferOnline, reportCode, reportSubType, smsMessage, note, selectedDetails])}
            appearance="home" prepareSms={!preferOnline}
            onSend={async () => {
              Keyboard.dismiss();
              await runSendAttempt(preferOnline ? 'online' : 'sms', !!failure);
            }} />
        ) : <View style={styles.disabledHold}>
          <HomeIcon name="warning" size={20} color="#fff" />
          <Text style={styles.disabledLabel}>{sending ? sendingLabel : preferOnline ? 'Hold to send SOS' : 'Hold to prepare SMS'}</Text>
        </View>)}
        {failure && preferOnline && !!smsRecipients && <Button label="Prepare SMS" onPress={sendViaSms} disabled={!readyToSend} fullWidth />}
        {locationUnavailable && <Button label="Try location again" onPress={handleRefreshLocation} variant="secondary" fullWidth />}
        {!localDraft && (locationUnavailable || (!smsRecipients && showSmsOption)) && (
          <Button label={'Call ' + emergencyNumber} onPress={callEmergency} variant="secondary" fullWidth />
        )}
      </ReviewAndSendPanel>
    );
  }

  return (
    <SafeAreaView style={smsStyles.screen}>
      <StatusBar barStyle="light-content" />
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
                <Text style={smsStyles.body}>{locationLabel ?? currentLocation.address}</Text>
                <Text style={smsStyles.body}>
                  {showCoordinates
                    ? currentLocation.latitude.toFixed(5) + ', ' + currentLocation.longitude.toFixed(5)
                    : locationAccuracy}
                </Text>
                <Text style={smsStyles.body}>{sosLocation?.kind === 'last_known' ? 'Last known · ' : ''}Updated {lastUpdated}</Text>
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
            {changedNotice}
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
        {preferOnline && (
          <>
            {!failure && <Text style={smsStyles.body}>Delivery: in-app alert</Text>}
            {onlineControl}
          </>
        )}
        {showSmsOption && (smsRecipients ? (
          <>
            {!failure && <Text style={smsStyles.body}>Delivery: send from Messages</Text>}
            <Button
              label={failure ? 'Send by SMS' : 'Continue to SMS'}
              variant={failure ? 'secondary' : 'primary'}
              onPress={sendViaSms}
              disabled={!readyToSend}
              fullWidth
            />
          </>
        ) : (
          <Text accessibilityRole="alert" style={smsStyles.body}>SMS reporting is unavailable.</Text>
        ))}
        {!localDraft && (locationUnavailable || (showSmsOption && !smsRecipients)) && (
          <Button
            label={'Call ' + emergencyNumber}
            variant="secondary"
            onPress={callEmergency}
            fullWidth
          />
        )}
      </View>
        <Modal
          visible={choosingDetails}
          animationType={reduced ? 'none' : 'slide'}
          onRequestClose={() => setChoosingDetails(false)}
        >
          <SafeAreaView style={smsStyles.screen}>
            <StatusBar barStyle="light-content" />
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
}

const styles = StyleSheet.create({
  guestPrompt: { gap: 6 },
  reviewHint: { color: entryColors.ink, fontFamily: entryFonts.body, fontSize: 14, lineHeight: 20 },
  disabledHold: { minHeight: 64, borderRadius: 32, backgroundColor: '#D8381E', opacity: 0.55,
    flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  disabledLabel: { color: '#fff', fontSize: 16, fontWeight: '700' },
});