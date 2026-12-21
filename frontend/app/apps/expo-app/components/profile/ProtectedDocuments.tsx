import { useCallback, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { PhotoKind } from '../../app/services/profile-photo';
import { useOwnPhoto } from './useOwnPhoto';

const documents: { kind: PhotoKind; title: string }[] = [
  { kind: 'citizenship_front', title: 'ID front' },
  { kind: 'citizenship_back', title: 'ID back' },
  { kind: 'photo', title: 'Selfie' },
];

function DocumentPhoto({ kind, title, userId }: { kind: PhotoKind; title: string; userId: number }) {
  const [attempt, setAttempt] = useState(0);
  const photo = useOwnPhoto(kind, userId, attempt);
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{title}</Text>
      {photo.status === 'ready' ? (
        <Image source={{ uri: photo.uri }} onError={photo.onError} accessibilityLabel={title} resizeMode="contain" style={styles.photo} />
      ) : photo.status === 'error' ? (
        <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)}>
          <Text style={styles.link}>Couldn’t load photo. Retry</Text>
        </Pressable>
      ) : (
        <Text style={styles.copy}>{photo.status === 'loading' ? 'Loading…' : 'Missing'}</Text>
      )}
    </View>
  );
}

export function ProtectedDocuments({ userId }: { userId: number }) {
  const [verified, setVerified] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const request = useRef(0);
  const active = useRef(false);
  const checking = useRef(false);
  const supported = Platform.OS === 'android' || Platform.OS === 'ios';

  useFocusEffect(useCallback(() => {
    active.current = true;
    const sub = AppState.addEventListener('change', state => {
      setForeground(state === 'active');
      if (state !== 'active') setVerified(false);
    });
    return () => {
      active.current = false;
      request.current += 1;
      checking.current = false;
      setVerified(false);
      setPending(false);
      sub?.remove();
    };
  }, []));

  async function verify() {
    if (!supported || !active.current || checking.current) return;
    checking.current = true;
    const current = ++request.current;
    setPending(true);
    setError('');
    try {
      const enrolled = await LocalAuthentication.getEnrolledLevelAsync();
      if (current !== request.current) return;
      if (enrolled === LocalAuthentication.SecurityLevel.NONE) {
        setError('Set up a device lock to view your documents.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify to view your identity documents',
        cancelLabel: 'Cancel',
      });
      if (current !== request.current) return;
      if (result.success) setVerified(true);
      else if (result.error !== 'user_cancel' && result.error !== 'system_cancel') {
        setError('Couldn’t verify it’s you. Try again.');
      }
    } catch {
      if (current === request.current) setError('Device verification is unavailable right now.');
    } finally {
      if (current === request.current) {
        checking.current = false;
        setPending(false);
      }
    }
  }

  if (verified && foreground) {
    return <>{documents.map(document => <DocumentPhoto key={document.kind} {...document} userId={userId} />)}</>;
  }

  return (
    <>
      <Text style={styles.notice}>
        {supported ? 'Documents are hidden on this device. Verify it’s you to view them.' :
          'Open Bachau on a phone with a device lock to view your documents.'}
      </Text>
      {documents.map(document => (
        <View key={document.kind} style={[styles.row, styles.lockedRow]}>
          <Text style={styles.label}>{document.title}</Text>
          <Text style={styles.badge}>Locked</Text>
        </View>
      ))}
      {!!error && <Text accessibilityRole="alert" style={styles.notice}>{error}</Text>}
      {supported && <Pressable accessibilityRole="button" accessibilityState={{ busy: pending, disabled: pending }}
        disabled={pending} onPress={() => { void verify(); }} style={styles.button}>
        <Text style={styles.buttonLabel}>{pending ? 'Verifying…' : 'Verify to view'}</Text>
      </Pressable>}
    </>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: 22, borderWidth: 1, borderColor: authColors.line, padding: 12, gap: 6 },
  lockedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  copy: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 13 },
  link: { fontFamily: authFonts.semibold, color: '#8A2412', textDecorationLine: 'underline', fontSize: 13 },
  notice: { fontFamily: authFonts.semibold, color: '#6B4700', backgroundColor: '#FDF1D8', borderRadius: 16,
    overflow: 'hidden', padding: 12, fontSize: 13, lineHeight: 18 },
  badge: { fontFamily: authFonts.bold, color: '#8A5A00', backgroundColor: '#FDF1D8', paddingHorizontal: 9,
    paddingVertical: 3, borderRadius: 16, overflow: 'hidden', fontSize: 11 },
  photo: { width: '100%', height: 180, borderRadius: 14, backgroundColor: authColors.soft },
  button: { height: 56, backgroundColor: authColors.ink, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontFamily: authFonts.bold, color: '#FFFFFF', fontSize: 14 },
});
