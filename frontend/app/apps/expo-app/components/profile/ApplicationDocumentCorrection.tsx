import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { authColors } from '../../app/config/authTheme';
import {
  uploadApplicationReplacement, type ApplicationDocumentRequest,
} from '../../app/services/applicationDocuments';
import { photoSizeError } from '../../app/services/photoLimits';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, roleStatusText as text } from './RoleStatusSheet';

export function ApplicationDocumentCorrection({ request, offline, onChange }: {
  request: ApplicationDocumentRequest;
  offline: boolean;
  onChange: () => void;
}) {
  const busy = useRef(false);
  const [selection, setSelection] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [working, setWorking] = useState<'picking' | 'uploading' | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<{ message: string; action: 'choose' | 'retry' } | null>(null);

  async function choose() {
    if (busy.current) return;
    busy.current = true;
    setWorking('picking');
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
      const asset = result.assets?.[0];
      if (!asset) return;
      const problem = photoSizeError(asset.fileSize);
      if (problem) {
        setError({ message: problem, action: 'choose' });
        return;
      }
      if (asset.mimeType && !['image/jpeg', 'image/jpg', 'image/png'].includes(asset.mimeType)) {
        setError({ message: 'Choose a JPEG or PNG photo.', action: 'choose' });
        return;
      }
      setSelection(asset);
    } catch {
      setError({ message: 'Could not open your photos. Try again.', action: 'choose' });
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  async function submit() {
    if (!selection || busy.current || offline) return;
    busy.current = true;
    setWorking('uploading');
    setError(null);
    try {
      await uploadApplicationReplacement(request.id, selection.uri);
      setSent(true);
      setSelection(null);
      onChange();
    } catch (reason) {
      const failure = reason as { statusCode?: number; data?: { detail?: unknown } };
      const detail = failure.data?.detail;
      const needsAnotherFile = [400, 413, 415, 422].includes(failure.statusCode ?? 0);
      setError({
        message: typeof detail === 'string' ? detail : 'Could not send the replacement.',
        action: needsAnotherFile ? 'choose' : 'retry',
      });
      if (needsAnotherFile) setSelection(null);
      if (failure.statusCode === 409) onChange();
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  if (sent || !request.pending) {
    return (
      <RoleStatusCard>
        <RoleStatusLabel label="Replacement received" tone="ok" />
        <Text accessibilityRole="header" style={text.title}>{request.document_label}</Text>
        <Text accessibilityLiveRegion="polite" style={text.body}>Your application is back in review.</Text>
      </RoleStatusCard>
    );
  }

  return (
    <RoleStatusCard>
      <RoleStatusLabel label="Document requested" tone="warn" />
      <Text accessibilityRole="header" style={text.title}>{request.document_label}</Text>
      <Text style={text.body}>{request.note}</Text>
      {selection && <Image source={{ uri: selection.uri }} accessibilityLabel="Selected replacement photo"
        resizeMode="contain" style={styles.preview} />}
      {offline && <Text accessibilityLiveRegion="polite" style={styles.notice}>{selection
        ? 'You’re offline. Your photo is selected. Reconnect to send it.'
        : 'You’re offline. Choose a photo now and send it after reconnecting.'}</Text>}
      {error && <View style={styles.errorBox}>
        <Text accessibilityRole="alert" style={styles.error}>{error.message}</Text>
        {error.action === 'retry' && selection && (
          <Text style={text.body}>Your photo is still selected.</Text>
        )}
      </View>}
      {working === 'uploading' && <ActivityIndicator accessibilityLabel="Sending replacement photo" color={authColors.red} />}
      <RoleStatusAction label={selection ? 'Change photo' : error ? 'Choose another photo' : 'Choose replacement photo'}
        onPress={() => void choose()} disabled={!!working} variant={selection ? 'secondary' : undefined} />
      {selection && <RoleStatusAction label={working === 'uploading' ? 'Sending…'
        : error?.action === 'retry' ? 'Try again' : 'Send replacement'}
        onPress={() => void submit()} disabled={!!working || offline} />}
    </RoleStatusCard>
  );
}

const styles = StyleSheet.create({
  preview: { height: 112, width: '100%', borderRadius: 12, backgroundColor: authColors.soft },
  notice: { ...text.body, padding: 12, borderRadius: 12, backgroundColor: authColors.soft },
  errorBox: { padding: 12, borderRadius: 12, backgroundColor: '#FBE1DA', gap: 4 },
  error: { color: authColors.error, fontSize: 14 },
});
