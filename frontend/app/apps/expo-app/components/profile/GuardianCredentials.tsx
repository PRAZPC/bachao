import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Plus } from 'lucide-react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import {
  guardianCredentialKinds, guardianCredentialsKey, listGuardianCredentials,
  removeGuardianCredential, submitGuardianCredential, type GuardianCredential, type GuardianCredentialKind,
} from '../../app/services/guardianCredentials';
import { makeRequestId } from '../../app/services/requestId';
import { photoSizeError } from '../../app/services/photoLimits';
import { HomeIcon } from '../home/HomeIcon';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { GlassBackdrop } from '../ui/GlassBackdrop';
import { GlassSurface } from '../ui/GlassSurface';
import { RoleStatusAction } from './RoleStatusSheet';
import { ProfileSheetHeader } from './ProfileSheetHeader';

export function GuardianCredentials({ certificateType, session, active, offline, reduced, openApplication }: {
  certificateType: string; session: number; active: boolean; offline: boolean; reduced: boolean; openApplication: () => void;
}) {
  const [panel, setPanel] = useState<'add' | GuardianCredential | null>(null);
  const query = useQuery({
    queryKey: [...guardianCredentialsKey, session],
    queryFn: listGuardianCredentials, enabled: active && !offline, retry: false,
    refetchInterval: active && !offline ? 20_000 : false,
  });
  return <>
    <GlassSurface variant="panel" style={styles.card}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.headingText}>Credentials</Text>
        {query.data && <Text style={styles.copy}>{query.data.credentials.length + Number(!!certificateType)} added</Text>}
      </View>
      {!!certificateType && <Pressable accessibilityRole="button" onPress={openApplication} style={styles.row}>
        <View style={styles.fill}><Text style={styles.label}>{certificateType}</Text>
          <Text style={styles.verified}>Verified in your Guardian application</Text></View>
        <HomeIcon name="next" color={authColors.muted} />
      </Pressable>}
      {query.data?.credentials.map(item => <Pressable accessibilityRole="button" key={item.id} onPress={() => setPanel(item)} style={styles.row}>
        <View style={styles.fill}>
          <Text style={styles.label}>{item.kind}</Text><Text style={styles.copy}>{item.details}</Text>
          <Text style={item.status === 'approved' ? styles.verified : styles.copy}>{credentialStatus(item)}</Text>
        </View>
        <HomeIcon name="next" color={authColors.muted} />
      </Pressable>)}
      {offline ? <Text style={styles.copy}>Reconnect to update your credentials.</Text> : query.isError ?
        <RoleStatusAction label="Couldn’t load credentials. Retry" variant="secondary" onPress={() => void query.refetch()} /> :
        query.isPending ? <Text accessibilityLiveRegion="polite" style={styles.copy}>Checking credentials…</Text> :
          <Pressable accessibilityRole="button" onPress={() => setPanel('add')} style={styles.row}>
            <Plus size={20} color={authColors.ink} /><Text style={styles.label}>Add a credential</Text>
          </Pressable>}
    </GlassSurface>
    {panel && active && <CredentialSheet item={panel === 'add' ? undefined :
      query.data?.credentials.find(item => item.id === panel.id) ?? panel}
      session={session} offline={offline} reduced={reduced} onClose={() => setPanel(null)} />}
  </>;
}

function credentialStatus(item: GuardianCredential) {
  return item.status === 'approved' ? 'Verified' : item.status === 'rejected' ? 'Declined' : 'Waiting for review';
}

function CredentialSheet({ item, session, offline, reduced, onClose }: {
  item?: GuardianCredential; session: number; offline: boolean; reduced: boolean; onClose: () => void;
}) {
  const bottom = useSafeAreaInsets().bottom;
  const queryClient = useQueryClient();
  const [type, setType] = useState<GuardianCredentialKind>('First aid');
  const [details, setDetails] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, !busy, true);

  async function choosePhoto() {
    if (inFlight.current || offline) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
      const chosen = result.assets?.[0];
      if (!chosen || result.canceled) return;
      const sizeError = photoSizeError(chosen.fileSize);
      if (sizeError || (chosen.mimeType && !['image/jpeg', 'image/jpg', 'image/png'].includes(chosen.mimeType))) {
        setError(sizeError || 'Choose a JPEG or PNG photo.');
        return;
      }
      setPhoto(chosen);
    } catch {
      setError('Couldn’t open your photos. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function apply() {
    if (offline || inFlight.current || (!item && (!photo || !details.trim())) || (item && !remove)) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      if (item) await removeGuardianCredential(item.id);
      else if (photo) {
        const fingerprint = [type, details.trim(), photo.uri].join('\n');
        if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, key: makeRequestId() };
        await submitGuardianCredential(type, details.trim(), photo.uri, request.current.key);
      }
      if (session !== ApiClient.getSessionVersion()) return;
      await queryClient.invalidateQueries({ queryKey: [...guardianCredentialsKey, session], exact: true });
      onClose();
    } catch {
      setError(item ? 'Couldn’t remove the credential. Try again.' : 'Couldn’t submit this credential. Your details are still here.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const title = item ? remove ? 'Remove credential?' : item.kind : 'Add a credential';
  return <Modal visible transparent animationType="none" onRequestClose={remove ? () => setRemove(false) : dismiss}>
    <GestureHandlerRootView style={styles.modal}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.scrim, { paddingBottom: Math.max(10, bottom) }]}>
        <Pressable accessible={false} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <Animated.View accessibilityViewIsModal style={[styles.sheet, slide]} pointerEvents={closing ? 'none' : 'auto'}
          entering={reduced ? undefined : sheetEnter}>
          <GlassBackdrop variant="profileSheet" />
          <DismissGrip gesture={gesture} label="Close credential" onPress={dismiss} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <ProfileSheetHeader title={title} back={remove} disabled={busy} onPress={remove ? () => setRemove(false) : dismiss} />
            {item ? remove ? <>
              <Text style={styles.copy}>Remove {item.kind} and its document from your Guardian profile?</Text>
              <RoleStatusAction label={busy ? 'Removing…' : 'Remove credential'} variant="danger" disabled={offline || busy} onPress={() => void apply()} />
              <RoleStatusAction label="Keep credential" variant="secondary" disabled={busy} onPress={() => setRemove(false)} />
            </> : <>
              <Text style={styles.label}>{credentialStatus(item)} · {item.reference}</Text>
              <Text style={styles.copy}>{item.details}</Text>
              <Text style={styles.copy}>{item.reviewed_at ? 'Reviewed ' : 'Submitted '}
                {new Date(item.reviewed_at ?? item.created_at).toLocaleDateString('en-GB')}</Text>
              {!!item.review_note && <Text style={styles.copy}>{item.review_note}</Text>}
              <RoleStatusAction label="Remove" variant="secondary" disabled={offline} onPress={() => setRemove(true)} />
            </> : <>
              <View style={styles.options}>
                {guardianCredentialKinds.map(kind => <Pressable key={kind} accessibilityRole="button"
                  accessibilityState={{ selected: type === kind, disabled: busy }} onPress={() => setType(kind)} disabled={busy}
                  style={[styles.option, type === kind && styles.selected]}><Text style={styles.label}>{kind}</Text></Pressable>)}
              </View>
              <TextInput accessibilityLabel="Credential details" placeholder="Issuer, number or plate"
                value={details} onChangeText={setDetails} maxLength={120} editable={!busy && !offline} style={styles.input} />
              <Pressable accessibilityRole="button" disabled={busy || offline} onPress={() => void choosePhoto()} style={styles.row}>
                <View style={styles.fill}><Text style={styles.label}>Document photo</Text>
                  <Text style={styles.copy}>{photo ? 'Attached · tap to change' : 'Required for review'}</Text></View>
                <HomeIcon name={photo ? 'safe' : 'next'} color={photo ? '#087263' : authColors.muted} />
              </Pressable>
              {photo && <Image accessibilityLabel="Selected document preview" source={{ uri: photo.uri }}
                resizeMode="contain" fadeDuration={0} style={styles.preview} />}
              <RoleStatusAction label={busy ? 'Working…' : 'Submit for verification'} disabled={busy || offline || !photo || !details.trim()}
                onPress={() => void apply()} />
            </>}
            {(offline || !!error) && <Text accessibilityRole="alert" style={styles.error}>{offline ? 'Reconnect to make changes.' : error}</Text>}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 20, gap: 5 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  headingText: { fontFamily: authFonts.bold, fontSize: 17, color: authColors.ink },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: authColors.line },
  fill: { flex: 1, minWidth: 0, gap: 4 },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  copy: { fontFamily: authFonts.body, fontSize: 13, lineHeight: 18, color: authColors.muted },
  verified: { fontFamily: authFonts.semibold, fontSize: 12, color: '#087263' },
  modal: { flex: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '91%', borderRadius: 34, overflow: 'hidden' },
  content: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 44, paddingHorizontal: 12, borderRadius: 22, justifyContent: 'center', backgroundColor: '#fff' },
  selected: { backgroundColor: '#FAE3D7' },
  input: { minHeight: 48, borderRadius: 16, paddingHorizontal: 12, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#fff', color: authColors.ink, fontFamily: authFonts.body },
  preview: { width: '100%', height: 150, backgroundColor: authColors.soft, borderRadius: 16 },
  error: { fontFamily: authFonts.body, fontSize: 13, color: '#8A2C1B' },
});
