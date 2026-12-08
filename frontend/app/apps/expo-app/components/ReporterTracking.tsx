import React, { useEffect, useState } from 'react';
import { Alert, Linking, SafeAreaView, ScrollView, StatusBar, Text, View } from 'react-native';
import { AppBar, Button, Card, StatusChip } from './ui';
import { colors } from '../app/config/theme';
import { smsStyles } from './reportScreenStyles';
import { SOSService } from '../app/services/api/sos.service';
import type { SOSStatusResponse } from '../app/services/api/types';
import {
  startSOSStatusPolling,
  describeSOSStatus,
  describeGuardianDistance,
} from '../app/services/sosStatusPoller';
import IncidentMap from './IncidentMap';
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
} from '../app/services/reporterLive';


type Props = {
  reference: string;
  kindText: string;
  emergencyNumber: string;
  guardians?: number;
  initialStatus?: SOSStatusResponse | null;
  fallbackLocation?: { latitude: number; longitude: number } | null;
  onDone: () => void;
};

export default function ReporterTracking({
  reference, kindText, emergencyNumber, guardians, initialStatus = null,
  fallbackLocation = null, onDone,
}: Props) {
  // What the server last said about the sent alert (null until the first check works).
  const [alertStatus, setAlertStatus] = useState<SOSStatusResponse | null>(initialStatus);
  const [confirmedClosure, setConfirmedClosure] = useState<'resolved' | 'cancelled' | null>(null);
  const [confirmingSafe, setConfirmingSafe] = useState(false);
  const [closingReport, setClosingReport] = useState(false);
  const [closeError, setCloseError] = useState('');
  const closeInFlight = React.useRef(false);

  useEffect(() => {
    if (confirmedClosure) return undefined;
    return startSOSStatusPolling({
      reference,
      fetchStatus: (reference) => SOSService.getStatus(reference),
      onStatus: setAlertStatus,
    });
  }, [reference, confirmedClosure]);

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

  const statusView = guardians === undefined ? null : describeSOSStatus(alertStatus, reference, guardians);
  const step = confirmedClosure ?? reporterStep(alertStatus);
  const pins = reporterPins(
    alertStatus,
    fallbackLocation,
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
      <AppBar onBack={closingReport ? undefined : onDone} title={reportFinished ? 'Report status' : 'Track your report'} />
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
            Reference {reference}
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
          <Button label="Done" onPress={onDone} fullWidth />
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
                  onPress={() => markSafe(reference)}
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
