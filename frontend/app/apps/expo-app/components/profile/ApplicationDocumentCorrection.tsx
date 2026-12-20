import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Image, StyleSheet, Text } from 'react-native';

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
  const [working, setWorking] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function choose() {
    if (busy.current || offline) return;
    busy.current = true;
    setWorking(true);
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
      const asset = result.assets?.[0];
      if (!asset) return;
      const problem = photoSizeError(asset.fileSize);
      if (problem) {
        setError(problem);
        return;
      }
      if (asset.mimeType && !['image/jpeg', 'image/jpg', 'image/png'].includes(asset.mimeType)) {
        setError('Choose a JPEG or PNG photo.');
        return;
      }
      setSelection(asset);
    } catch {
      setError('Could not open your photos. Try again.');
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  async function submit() {
    if (!selection || busy.current || offline) return;
    busy.current = true;
    setWorking(true);
    setError('');
    try {
      await uploadApplicationReplacement(request.id, selection.uri);
      setSent(true);
      setSelection(null);
      onChange();
    } catch (reason) {
      const failure = reason as { statusCode?: number; data?: { detail?: unknown } };
      const detail = failure.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Could not send the replacement. Try again.');
      if (failure.statusCode === 409) onChange();
    } finally {
      busy.current = false;
      setWorking(false);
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
      {offline && <Text style={text.body}>Reconnect to upload your replacement.</Text>}
      {selection && <Image source={{ uri: selection.uri }} accessibilityLabel="Selected replacement photo"
        resizeMode="contain" style={styles.preview} />}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <RoleStatusAction label={selection ? 'Change photo' : 'Choose replacement photo'}
        onPress={() => void choose()} disabled={working || offline} variant={selection ? 'secondary' : undefined} />
      {selection && <RoleStatusAction label={working ? 'Sending…' : 'Send replacement'}
        onPress={() => void submit()} disabled={working || offline} />}
    </RoleStatusCard>
  );
}

const styles = StyleSheet.create({
  preview: { height: 112, width: '100%', borderRadius: 12, backgroundColor: authColors.soft },
  error: { color: authColors.error, fontSize: 14 },
});
