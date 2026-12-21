import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, BackHandler, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { authColors, authFonts } from '../../app/config/authTheme';
import { checkDeviceLocationPermission, recentDevicePosition, recentPositionAge, refreshDevicePosition } from '../../app/services/devicePosition';
import ApiClient from '../../app/services/api/client';
import { confirmLocationStop, locationStopPending, LiveLocationService, queueLocationStop, rememberLocationOrigin, type ShareDuration } from '../../app/services/api/liveLocation';
import { ownShareKey } from '../LiveLocationPublisher';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { GlassBackdrop } from '../ui/GlassBackdrop';
import { ContactsSheet } from './ContactsSheet';
import { RoleStatusAction } from './RoleStatusSheet';

const durations: { value: ShareDuration; label: string }[] = [
  { value: 'hour', label: '1 hour' },
  { value: 'manual', label: 'Until I stop' },
  { value: 'report', label: 'Until report closes' },
];

export function LiveLocationSheet({ reference, offline, onClose }: {
  reference?: string; offline: boolean; onClose: () => void;
}) {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const query = useQueryClient();
  const ownKey = ownShareKey(session);
  const own = useQuery({ queryKey: ownKey, queryFn: LiveLocationService.mine, enabled: !offline, retry: false });
  const share = own.data?.share;
  const live = share?.active ? share : null;
  const contacts = useQuery({ queryKey: ['live-location', 'contacts', session], queryFn: LiveLocationService.contacts,
    enabled: !offline && !live, retry: false });
  const [picked, setPicked] = useState<string[]>([]);
  const [duration, setDuration] = useState<ShareDuration>('hour');
  const [consent, setConsent] = useState(false);
  const [ended, setEnded] = useState(false);
  const [stoppingOnReconnect, setStoppingOnReconnect] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [denied, setDenied] = useState(false);
  const [editingContacts, setEditingContacts] = useState(false);
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, !busy, true);
  const selected = contacts.data?.contacts.filter(item => item.available && picked.includes(item.id)) ?? [];

  useEffect(() => {
    if (!live) return;
    let current = true;
    void locationStopPending(live).then(pending => {
      if (current && pending) setStoppingOnReconnect(true);
    }).catch(() => {});
    return () => { current = false; };
  }, [live]);

  function reset() {
    setEnded(false);
    setStoppingOnReconnect(false);
    setPicked([]);
    setError('');
  }

  async function start() {
    if (inFlight.current || offline || !selected.length) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setDenied(false);
    try {
      if (!await checkDeviceLocationPermission(true)) {
        setDenied(true);
        setError('Location access is off. Allow access while using Bachao to share.');
        return;
      }
      const fix = recentDevicePosition(recentPositionAge) ?? await refreshDevicePosition(true);
      if (!fix || Date.now() - fix.timestamp > recentPositionAge) {
        setError('Couldn’t find your current location. Try again.');
        return;
      }
      if (ApiClient.getSessionVersion() !== session) return;
      await query.cancelQueries({ queryKey: ownKey });
      if (ApiClient.getSessionVersion() !== session) return;
      const result = await LiveLocationService.start(selected.map(item => item.id), duration, reference, fix);
      try {
        await rememberLocationOrigin(result);
      } catch {
        await queueLocationStop(result).catch(() => {});
        await confirmLocationStop(result).catch(() => {});
        throw new Error('Couldn’t save sharing on this device. Try again.');
      }
      query.setQueryData(ownKey, { share: result });
      setConsent(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t start sharing. Try again.');
      void own.refetch();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function stop() {
    if (!live || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await queueLocationStop(live).catch(() => {});
      setStoppingOnReconnect(true);
      if (offline) return;
      if (ApiClient.getSessionVersion() !== session) return;
      await query.cancelQueries({ queryKey: ownKey });
      if (ApiClient.getSessionVersion() !== session) return;
      const result = await confirmLocationStop(live);
      query.setQueryData(ownKey, { share: result });
      setEnded(true);
    } catch {
      setStoppingOnReconnect(true);
      setError('Paused on this phone. Bachao will confirm stopping when the connection returns.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (Platform.OS !== 'android' || editingContacts) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [dismiss, editingContacts]);

  if (editingContacts) return <ContactsSheet session={session} offline={offline} reduced={reduced} startAdding onClose={() => {
    setEditingContacts(false);
    void contacts.refetch();
  }} />;

  const sheet = <View style={[styles.frame, { paddingBottom: Math.max(bottom, 10) }]}>
    <Pressable accessible={false} disabled={busy} style={StyleSheet.absoluteFill} onPress={dismiss} />
    <Animated.View style={[styles.anchor, slide]} pointerEvents={closing ? 'none' : 'auto'}>
      <Animated.View style={styles.sheet} entering={reduced ? undefined : sheetEnter} accessibilityViewIsModal>
        <GlassBackdrop variant="profileSheet" />
        <DismissGrip gesture={gesture} label="Close location sharing" onPress={dismiss} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.heading}>Share live location</Text>
          {offline ? <>
            <Text style={styles.copy}>{stoppingOnReconnect ? 'Location updates stopped on this phone. Reconnect to confirm.' : live
              ? 'You’re offline. Your contacts see your last position.' : 'You’re offline. Reconnect to manage location sharing.'}</Text>
            {live && !stoppingOnReconnect && <RoleStatusAction label="Stop sharing" onPress={() => void stop()} disabled={busy} />}
            <RoleStatusAction label="Done" variant="secondary" onPress={dismiss} />
          </> : live && stoppingOnReconnect ? <>
            <Text style={styles.copy}>Location updates stopped on this phone. Waiting for confirmation.</Text>
            <RoleStatusAction label={busy ? 'Stopping…' : 'Confirm stop now'} onPress={() => void stop()} disabled={busy} />
            <RoleStatusAction label="Done" variant="secondary" onPress={dismiss} />
          </> : live ? <>
            <Text style={styles.notice}>Sharing with {live.recipients.join(', ') || 'your selected contacts'}</Text>
            <View style={styles.summary}>
              <View style={[styles.summaryItem, styles.summaryDivider]}>
                <Text style={styles.copy}>For</Text>
                <Text style={styles.name}>{live.duration === 'hour' && live.expires_at
                  ? 'Until ' + new Date(live.expires_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                  : live.duration === 'report' ? 'Until the report closes' : 'Until you stop'}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.copy}>Shared</Text>
                <Text style={styles.name}>Live position</Text>
                <Text style={styles.copy}>Notes and Medical ID stay private.</Text>
              </View>
            </View>
            <Text style={styles.copy}>Your position updates while you use Bachao.</Text>
            <RoleStatusAction label={busy ? 'Stopping…' : 'Stop sharing'} disabled={busy} onPress={() => void stop()} />
          </> : ended || stoppingOnReconnect ? <>
            <Text style={styles.copy}>Sharing stopped. Your contacts see your last position marked as old.</Text>
            <RoleStatusAction label="Done" onPress={dismiss} />
            <RoleStatusAction label="Share again" variant="secondary" onPress={reset} />
          </> : own.isError ? <>
            <Text style={styles.copy}>Couldn’t check whether location sharing is active.</Text>
            <RoleStatusAction label="Try again" onPress={() => void own.refetch()} />
          </> : own.isPending || contacts.isPending ? <ActivityIndicator accessibilityLabel="Loading location sharing" />
          : contacts.isError ? <>
            <Text style={styles.copy}>Couldn’t load your emergency contacts.</Text>
            <RoleStatusAction label="Try again" onPress={() => void contacts.refetch()} />
          </> : consent ? <>
            <View style={styles.permission}>
              <Text style={styles.name}>Allow Bachao to use your location?</Text>
              <Text style={styles.copy}>Bachao will send your position to {selected.map(item => item.name).join(', ')} while you use the app.</Text>
            </View>
            <RoleStatusAction label={busy ? 'Finding location…' : 'While using the app'} disabled={busy} onPress={() => void start()} />
            {denied && <RoleStatusAction label="Open settings" variant="secondary" onPress={() => void Linking.openSettings().catch(() => setError('Open system Settings to allow location access.'))} />}
            <RoleStatusAction label="Not now" variant="secondary" disabled={busy} onPress={() => { setConsent(false); setError(''); }} />
          </> : !contacts.data?.contacts.length ? <>
            <Text style={styles.copy}>You have no emergency contacts yet. Add one to share with.</Text>
            <RoleStatusAction label="Add a contact" onPress={() => setEditingContacts(true)} />
            <RoleStatusAction label="Not now" variant="secondary" onPress={dismiss} />
          </> : <>
            <Text style={styles.copy}>Choose who can follow you. Contacts open the share from Alerts in Bachao.</Text>
            <View style={styles.contactList}>
            {contacts.data.contacts.map(item => (
              <Pressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={item.name}
                accessibilityState={{ checked: picked.includes(item.id), disabled: !item.available }}
                disabled={!item.available} style={styles.contact}
                onPress={() => setPicked(current => current.includes(item.id) ? current.filter(key => key !== item.id) : [...current, item.id])}>
                <View accessible={false} style={styles.avatar}>
                  <Text style={styles.name}>{item.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</Text>
                </View>
                <View style={styles.contactText}><Text style={styles.name}>{item.name}</Text>
                  {!item.available && <Text style={styles.copy}>Bachao account required</Text>}</View>
                <View style={[styles.switch, picked.includes(item.id) && styles.checked]}>
                  <View style={styles.thumb} />
                </View>
              </Pressable>
            ))}
            </View>
            <View style={styles.chips}>
              {durations.filter(item => item.value !== 'report' || reference).map(item => (
                <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: duration === item.value }}
                  style={[styles.chip, duration === item.value && styles.chipActive]} onPress={() => setDuration(item.value)}>
                  <Text style={styles.name}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.copy}>Shares live position with {selected.length} of {contacts.data.contacts.length} contacts.</Text>
            <RoleStatusAction label={selected.length ? 'Start sharing' : 'Pick someone'} disabled={!selected.length}
              onPress={() => { setConsent(true); setError(''); }} />
          </>}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  </View>;

  if (Platform.OS === 'android') return <View style={styles.overlay}>{sheet}</View>;

  return <Modal transparent visible animationType="none" onRequestClose={dismiss}>
    <GestureHandlerRootView style={styles.root}>{sheet}</GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, elevation: 100 },
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  anchor: { width: '100%', maxWidth: 520, maxHeight: '86%' },
  sheet: { maxHeight: '100%', flexShrink: 1, borderRadius: 32, padding: 14, paddingTop: 0, overflow: 'hidden', backgroundColor: authColors.paper },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 10, paddingBottom: 6 },
  heading: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  copy: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted },
  notice: { fontFamily: authFonts.semibold, color: authColors.ink, backgroundColor: '#E4F4EF', borderRadius: 16, padding: 12 },
  name: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 14 },
  permission: { gap: 6, borderWidth: 1, borderColor: authColors.line, borderRadius: 20, padding: 12, backgroundColor: '#FFFFFFCC' },
  summary: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFCC' },
  summaryItem: { flex: 1, gap: 4, padding: 12 },
  summaryDivider: { borderRightWidth: 1, borderColor: authColors.line },
  contactList: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#FFFFFFCC' },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: authColors.line },
  contactText: { flex: 1 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: authColors.soft },
  switch: { width: 46, height: 28, padding: 3, borderRadius: 14, backgroundColor: '#D6D6DA' },
  checked: { backgroundColor: authColors.teal, alignItems: 'flex-end' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 46, paddingHorizontal: 12, borderRadius: 24, justifyContent: 'center', backgroundColor: authColors.soft },
  chipActive: { backgroundColor: '#FBE1DA' },
  error: { fontFamily: authFonts.semibold, color: authColors.error },
});
