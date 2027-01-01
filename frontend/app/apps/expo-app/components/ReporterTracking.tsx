import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Linking, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ApiClient from '../app/services/api/client';
import { SOSService } from '../app/services/api/sos.service';
import type { SOSStatusResponse } from '../app/services/api/types';
import { homeCategories } from '../app/data/homeEmergencies';
import { startSOSStatusPolling, type SOSConnection } from '../app/services/sosStatusPoller';
import { isResponderPositionStale, reporterPins, reporterRoute, reporterStep, responderPositionExpiresAt, routeSummary } from '../app/services/reporterLive';
import type { TrackingMapState } from '../app/services/homeMapHtml';
import { responseMapRoute } from '../app/services/mapHtml';
import { getIncidentType } from '../app/utils/smsEncoder';
import { HomeMap } from './home/HomeMap';
import { ReportClosed, ReportClosureConfirmation } from './reporting/ReportClosure';
import { TrackingPanel } from './reporting/TrackingPanel';

export type ReporterTrack = {
  reference: string;
  kindText: string;
  emergencyNumber: string;
  guardians?: number;
  initialStatus?: SOSStatusResponse | null;
  fallbackLocation?: { latitude: number; longitude: number } | null;
};

type Props = ReporterTrack & {
  onDone: () => void;
  onReturnHome?: () => void;
  onMapChange?: (map: TrackingMapState) => void;
  onSheetHeight?: (height: number) => void;
  onShare?: () => void;
  sharingOpen?: boolean;
};

export default function ReporterTracking({
  reference, kindText, emergencyNumber, guardians, initialStatus = null,
  fallbackLocation = null, onDone, onReturnHome, onMapChange, onSheetHeight, onShare, sharingOpen,
}: Props) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const bottom = Math.max(22, insets.bottom + 8);
  const [{ status: alertStatus, receivedAt }, setReportSnapshot] = useState(() => ({
    status: initialStatus, receivedAt: Date.now(),
  }));
  const [expiredPosition, setExpiredPosition] = useState<number | null>(null);
  const [connection, setConnection] = useState<SOSConnection>('connected');
  const [restored, setRestored] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [rechecking, setRechecking] = useState(false);
  const previousConnection = useRef<SOSConnection>('connected');
  const [confirmedClosure, setConfirmedClosure] = useState<'resolved' | 'cancelled' | null>(null);
  const [confirmingSafe, setConfirmingSafe] = useState(false);
  const [closingReport, setClosingReport] = useState(false);
  const [closeError, setCloseError] = useState('');
  const [height, setHeight] = useState(320);
  const closeInFlight = useRef(false);
  const updateSheetHeight = useCallback((next: number) => {
    setHeight(next);
    onSheetHeight?.(next + bottom);
  }, [bottom, onSheetHeight]);

  useFocusEffect(useCallback(() => {
    if (confirmedClosure) return;
    let toast: ReturnType<typeof setTimeout> | undefined;
    const stop = startSOSStatusPolling({
      reference,
      fetchStatus: (id) => SOSService.getStatus(id),
      onStatus: status => setReportSnapshot({ status, receivedAt: Date.now() }),
      onConnection: state => {
        setRechecking(false);
        setConnection(state);
        if (state === previousConnection.current) return;
        clearTimeout(toast);
        setRestored(state === 'connected');
        if (state === 'connected') toast = setTimeout(() => setRestored(false), 2300);
        previousConnection.current = state;
      },
    });
    return () => {
      stop();
      clearTimeout(toast);
      setRestored(false);
    };
  }, [reference, confirmedClosure, retryCount]));

  const closeConfirmation = useCallback(() => {
    if (closeInFlight.current) return;
    setConfirmingSafe(false);
    setCloseError('');
  }, []);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sharingOpen) return false;
      if (confirmingSafe || closeError) closeConfirmation();
      else if (!closeInFlight.current) onDone();
      return true;
    });
    return () => sub.remove();
  }, [closeConfirmation, closeError, confirmingSafe, onDone, sharingOpen]));

  const step = confirmedClosure ?? reporterStep(alertStatus);
  const finished = step === 'resolved' || step === 'cancelled';
  const guardian = alertStatus?.guardian;
  const [callingResponder, setCallingResponder] = useState(false);
  const callInFlight = useRef(false);
  const canCall = connection === 'connected' && !finished && !confirmingSafe && guardian?.can_call === true;
  const readyToCall = useRef(false);
  useEffect(() => {
    readyToCall.current = canCall;
    return () => { readyToCall.current = false; };
  }, [canCall]);
  const expiry = responderPositionExpiresAt(alertStatus, receivedAt);
  const positionExpired = expiry !== null && (expiredPosition === expiry || expiry <= Date.now());
  useEffect(() => {
    if (expiry === null) return;
    const delay = expiry - Date.now();
    if (delay <= 0) return;
    const timeout = setTimeout(() => setExpiredPosition(expiry), delay);
    return () => clearTimeout(timeout);
  }, [expiry]);
  const showResponderPosition = connection !== 'unavailable' && !positionExpired;
  const stalePosition = isResponderPositionStale(alertStatus);
  const route = routeSummary(alertStatus);
  const etaValue = route ? guardian?.route?.minutes : guardian?.estimated_arrival_min;
  const eta = typeof etaValue === 'number' && Number.isFinite(etaValue) && etaValue >= 0
    ? Math.max(1, Math.round(etaValue)) : undefined;

  const map = useMemo<TrackingMapState>(() => {
    const pins = reporterPins(alertStatus, fallbackLocation);
    const point = pins.find(pin => pin.kind === 'me');
    const responder = showResponderPosition ? pins.find(pin => pin.kind === 'guardian') : null;
    return {
      reference,
      point: point ? { lat: point.lat, lng: point.lng } : null,
      guardian: responder ? { lat: responder.lat, lng: responder.lng } : null,
      route: responder ? reporterRoute(alertStatus) : [],
      stale: stalePosition || connection === 'stale' || connection === 'unavailable',
      vehicle: responder && (alertStatus?.type === 'Medical' || alertStatus?.type === 'Accident')
        ? 'ambulance' : undefined,
    };
  }, [alertStatus, connection, fallbackLocation, reference, showResponderPosition, stalePosition]);

  useEffect(() => { onMapChange?.(map); }, [map, onMapChange]);

  const markSafe = async () => {
    if (closeInFlight.current || finished) return;
    closeInFlight.current = true;
    setClosingReport(true);
    try {
      const result = await SOSService.markSafe(reference);
      const status = result.status.toLowerCase();
      if (result.reference !== reference || (status !== 'resolved' && status !== 'cancelled')) {
        throw new Error('Unexpected close response');
      }
      setConfirmedClosure(status);
      setConfirmingSafe(false);
      setCloseError('');
    } catch {
      setConfirmingSafe(false);
      setCloseError('We couldn’t confirm you’re safe. Keep tracking or try again.');
    } finally {
      closeInFlight.current = false;
      setClosingReport(false);
    }
  };

  const localSmoke = __DEV__ && process.env.EXPO_PUBLIC_BACHAO_LOCAL_SMOKE === '1';
  const callEmergencyNumber = () => {
    if (localSmoke) return;
    Linking.openURL('tel:' + emergencyNumber).catch(() =>
      Alert.alert('Could not start the call', 'Call ' + emergencyNumber + ' directly.'),
    );
  };

  const callResponder = async () => {
    if (localSmoke || !readyToCall.current || callInFlight.current) return;
    callInFlight.current = true;
    setCallingResponder(true);
    const session = ApiClient.getSessionVersion();
    try {
      const { phone } = await SOSService.getResponderContact(reference);
      if (!readyToCall.current || session !== ApiClient.getSessionVersion()) return;
      if (!/^\+977\d{10}$/.test(phone)) throw new Error('Invalid responder number');
      await Linking.openURL('tel:' + phone);
    } catch {
      if (readyToCall.current && session === ApiClient.getSessionVersion()) {
        Alert.alert('Could not reach your responder', 'Try again or call ' + emergencyNumber + ' from tracking.');
      }
    } finally {
      callInFlight.current = false;
      setCallingResponder(false);
    }
  };

  const category = homeCategories.find(item => getIncidentType(item.code).apiType === (alertStatus?.type ?? kindText));
  const panel = finished ? <ReportClosed reference={reference} state={step}
    markedSafe={confirmedClosure === 'resolved'} bottom={bottom} onDone={onReturnHome ?? onDone} /> : (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents={confirmingSafe ? 'none' : 'box-none'}
        accessibilityElementsHidden={confirmingSafe}
        importantForAccessibility={confirmingSafe ? 'no-hide-descendants' : 'auto'}>
        <TrackingPanel
          bottom={bottom} reduced={reduced} onHeightChange={updateSheetHeight}
          step={step} connection={connection} restored={restored} reference={reference}
          onRetry={() => { setRechecking(true); setRetryCount(value => value + 1); }}
          rechecking={rechecking} lastPosition={!!map.guardian} stalePosition={stalePosition} positionExpired={positionExpired}
          directionOnly={responseMapRoute(map.route, map.guardian, map.point, 'incoming')?.tone === 'direction'}
          art={category?.image}
          responder={guardian ? { name: guardian.name, role: guardian.certificate_type, verified: guardian.verified,
            vehicle: guardian.vehicle, plate: guardian.vehicle_plate, assignmentReason: guardian.assignment_reason } : undefined}
          eta={eta} estimateDetail={route ? 'Driving estimate without traffic.' :
            guardian?.estimated_arrival_min != null ? 'Arrival estimate shared by your responder.' : undefined}
          detail={guardians === undefined ? 'No responder has answered yet.' :
            `No responder has answered yet · ${guardians} ${guardians === 1 ? 'guardian' : 'guardians'} notified`}
          emergencyNumber={emergencyNumber} onCall={localSmoke ? undefined : callEmergencyNumber}
          onCallResponder={!localSmoke && canCall ? callResponder : undefined} callingResponder={callingResponder}
          onSafe={() => setConfirmingSafe(true)} onBack={onDone} onShare={onShare}
          closureError={closeError} closingReport={closingReport}
          onRetryClosure={markSafe} onKeepTracking={closeConfirmation}
        />
      </View>
      {confirmingSafe && (
        <ReportClosureConfirmation pending={closingReport}
          onKeepTracking={closeConfirmation} onConfirm={markSafe} />
      )}
    </>
  );

  if (onMapChange) return panel;
  return (
    <View style={styles.root}>
      <StatusBar style={finished ? 'light' : 'dark'} />
      <HomeMap state={{ point: map.point, tracking: map, bottom: height + bottom,
        recenter: 0, activity: false, reducedMotion: reduced }} />
      {panel}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ECE9E2' },
});
