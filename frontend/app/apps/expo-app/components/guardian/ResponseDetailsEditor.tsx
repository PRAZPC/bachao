import { useRef, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { GuardiansService } from '../../app/services/api/guardians.service';
import type { GuardianResponseDetails } from '../../app/services/api/types';
import { GuardianResponseButton } from './GuardianResponseSheet';

export function ResponseDetailsEditor({ incidentId }: { incidentId: number }) {
  const [details, setDetails] = useState<GuardianResponseDetails>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const inFlight = useRef(false);

  async function open() {
    if (inFlight.current) return;
    inFlight.current = true;
    setEditing(true);
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      setDetails(await GuardiansService.getResponseDetails(incidentId));
    } catch {
      setError('Couldn’t open response details. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function save() {
    if (!details || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await GuardiansService.saveResponseDetails(incidentId, {
        vehicle: details.vehicle.trim(), plate: details.plate.trim(), share_phone: details.share_phone,
      });
      setEditing(false);
      setDetails(undefined);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t save response details.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!editing) return <>
    <GuardianResponseButton label="Response details" onPress={() => void open()} />
    {saved && <Text accessibilityLiveRegion="polite" style={styles.copy}>Response details saved.</Text>}
  </>;

  return <View style={styles.form}>
    <Text accessibilityRole="header" style={styles.label}>Response details</Text>
    <Text style={styles.copy}>Only the reporter can see these details while this response is active.</Text>
    {details ? <>
      <Text style={styles.label}>Vehicle (optional)</Text>
      <TextInput accessibilityLabel="Vehicle" style={styles.input} value={details.vehicle} maxLength={100}
        editable={!busy} onChangeText={vehicle => setDetails({ ...details, vehicle })} />
      <Text style={styles.label}>Plate (optional)</Text>
      <TextInput accessibilityLabel="Vehicle plate" style={styles.input} value={details.plate} maxLength={24}
        editable={!busy} onChangeText={plate => setDetails({ ...details, plate })} />
      <View style={styles.switchRow}>
        <Text style={[styles.copy, styles.switchLabel]}>Let the reporter call my verified number</Text>
        <Switch accessibilityLabel="Let the reporter call my verified number" value={details.share_phone}
          disabled={busy || !details.can_share_phone}
          onValueChange={share_phone => setDetails({ ...details, share_phone })} />
      </View>
      {!details.can_share_phone && <Text style={styles.copy}>A verified account number is required to offer calls.</Text>}
      <GuardianResponseButton primary label={busy ? 'Saving…' : 'Save details'} disabled={busy}
        onPress={() => void save()} />
    </> : <GuardianResponseButton label={busy ? 'Opening…' : 'Try again'} disabled={busy} onPress={() => void open()} />}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <GuardianResponseButton label="Cancel editing" disabled={busy}
      onPress={() => { setEditing(false); setDetails(undefined); setError(''); }} />
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: 8, padding: 12, borderRadius: 22, borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFCC' },
  copy: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14 },
  label: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 15 },
  input: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderColor: authColors.line, borderRadius: 16,
    fontFamily: authFonts.body, color: authColors.ink, backgroundColor: authColors.white },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 },
  switchLabel: { flex: 1 },
  error: { fontFamily: authFonts.semibold, color: authColors.error },
});
