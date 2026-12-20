import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { homeCategories, homeProblems } from '../../app/data/homeEmergencies';
import ApiClient from '../../app/services/api/client';
import { GuardiansService } from '../../app/services/api/guardians.service';
import type { GuardianAlertRadius, GuardianProfile } from '../../app/services/api/types';
import { guardianAlertPreviewKey, minutesAgo } from '../../app/services/guardianIncidents';
import { LocationService } from '../../app/services/locationService';
import { getIncidentType } from '../../app/utils/smsEncoder';
import { HomeIcon } from '../home/HomeIcon';
import { GlassButton, GlassSurface } from '../ui/GlassSurface';
import { GuardianCredentials } from './GuardianCredentials';
import { guardianProfileKey } from './useRoleApplicationStatus';

export function GuardianProfilePanel({ profile, session, active, offline, reduced, area }: {
  profile: GuardianProfile; session: number; active: boolean; offline: boolean; reduced: boolean; area: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const alertKey = [...guardianAlertPreviewKey, session] as const;
  const alerts = useQuery({
    queryKey: alertKey,
    queryFn: () => GuardiansService.getAlertPreview(),
    enabled: active && !offline && profile.is_approved,
    refetchInterval: active && !offline ? 20_000 : false,
    retry: false,
  });
  const preview = !offline && !alerts.isError ? alerts.data : undefined;
  const alert = preview?.alert;
  const alertAge = alert ? minutesAgo(alert.created_at, Date.now()) : null;
  const radius = profile.alert_radius_km ?? null;
  const zone = profile.zone?.trim() || area;

  async function changeRadius(next: GuardianAlertRadius | null) {
    if (inFlight.current || offline || radius === next) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = await GuardiansService.setAlertRadius(next);
      if (ApiClient.getSessionVersion() !== session) return;
      queryClient.setQueryData<GuardianProfile>([...guardianProfileKey, session],
        current => current ? { ...current, alert_radius_km: result.alert_radius_km } : current);
      void queryClient.invalidateQueries({ queryKey: alertKey });
    } catch {
      setNotice('Couldn’t save your alert radius. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  const category = alert && homeCategories.find(item => getIncidentType(item.code).apiType.toLowerCase() === alert.type.toLowerCase());
  const problem = alert?.sub_type && homeProblems.find(item => item.subType === alert.sub_type);
  const alertTitle = alert ? (problem && problem.title) || category?.title || alert.type : 'Guardian alerts';

  async function changeDuty(on: boolean) {
    if (inFlight.current || offline || on === profile.is_available) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      const result = await GuardiansService.setAvailability(on);
      if (ApiClient.getSessionVersion() !== session) return;
      queryClient.setQueryData<GuardianProfile>([...guardianProfileKey, session],
        current => current ? { ...current, is_available: result.is_available } : current);
      void queryClient.invalidateQueries({ queryKey: alertKey });
      if (!result.is_available) return;
      try {
        const fix = await LocationService.getLocationForSOS();
        if (ApiClient.getSessionVersion() !== session) return;
        if (fix.kind === 'fresh') {
          await GuardiansService.sendLocation(fix.latitude, fix.longitude);
          void queryClient.invalidateQueries({ queryKey: alertKey });
        }
        else setNotice('Couldn’t get a current location. Open Guardian alerts to try sharing it again.');
      } catch {
        setNotice('Couldn’t share your location. Open Guardian alerts to try again.');
      }
    } catch {
      setNotice('Couldn’t change your duty status. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const alertDetail = offline ? 'Reconnect to check for updates' : alerts.isError ? 'Open alerts to retry' :
    !preview ? 'Checking for alerts…' : preview.state === 'assigned' ? 'Resume your assigned response' :
      preview.state === 'off_duty' ? 'Go on duty to receive nearby alerts' :
        preview.state === 'location_needed' ? 'Share a current location in Guardian alerts' :
          alertAge === null ? 'No nearby alerts right now' : alertAge === 0 ? 'Just reported' : alertAge + ' min ago';
  function openAlerts() {
    if (alert) router.push({ pathname: '/(online)/guardian-incidents', params: { incident: String(alert.id) } });
    else router.push('/(online)/guardian-incidents');
  }

  return <View style={styles.group}>
    <GlassSurface variant="panel" style={styles.panel}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>Duty</Text>
        {!!zone && <Text numberOfLines={1} style={styles.detail}>{zone}</Text>}
      </View>
      <View style={styles.segment}>
        {[true, false].map(on => (
          <Pressable key={String(on)} accessibilityRole="button"
            accessibilityState={{ selected: profile.is_available === on, disabled: offline || busy }}
            disabled={offline || busy} onPress={() => void changeDuty(on)}
            style={[styles.option, profile.is_available === on && styles.selected]}>
            <Text style={[styles.label, profile.is_available !== on && styles.unselectedText]}>{on ? 'On duty' : 'Off duty'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.heading}>
        <Text style={styles.label}>Alert radius</Text>
        {radius !== null ? <Pressable accessibilityRole="button" accessibilityLabel="Use default dispatch range"
          onPress={() => void changeRadius(null)} disabled={offline || busy}
          hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}>
          <Text style={styles.detail}>Use default</Text>
        </Pressable> : <Text style={styles.detail}>Default range</Text>}
      </View>
      <View style={styles.radiusOptions}>
        {([1, 2, 5] as const).map(item => <Pressable key={item} style={[styles.radius, radius === item && styles.radiusSelected]}
          accessibilityRole="button" accessibilityState={{ selected: radius === item, disabled: offline || busy }}
          disabled={offline || busy} onPress={() => void changeRadius(item)}>
          <Text style={[styles.label, radius === item && styles.radiusText]}>{item} km</Text>
        </Pressable>)}
      </View>
      {(offline || busy || !!notice) && <Text accessibilityLiveRegion="polite" style={styles.detail}>
        {offline ? 'Reconnect to change your duty status.' : busy ? 'Updating duty status…' : notice}
      </Text>}
    </GlassSurface>
    <GlassButton variant="card" tone="peach" accessibilityRole="button" accessibilityLabel="Open Guardian alerts"
      accessibilityHint={alert ? alertTitle + ' · ' + alertDetail + (alert.distance_km == null ? '' : ' · ' + alert.distance_km + ' km') : alertDetail}
      onPress={openAlerts} style={styles.panel}>
      <View style={styles.heading}>
        <Text style={styles.title}>Alerts for you</Text>
        {!!preview?.count && <Text accessibilityLabel={preview.count + ' nearby alerts'} style={styles.countBadge}>{preview.count}</Text>}
      </View>
      <View style={styles.alertRow}>
        {category && <Image source={category.image} resizeMode="contain" fadeDuration={0} style={styles.art} />}
        <View style={styles.copy}>
          <Text style={alert ? styles.alertTitle : styles.label}>{alertTitle}</Text>
          <Text style={styles.detail}>{alertDetail}</Text>
        </View>
        {alert?.distance_km != null && <Text style={styles.distanceBadge}>{alert.distance_km} km</Text>}
        <HomeIcon name="next" />
      </View>
    </GlassButton>
    <View style={styles.pair}>
    <GlassSurface variant="card" tone="lavender" style={[styles.panel, styles.metric]}>
      <Text accessibilityRole="header" style={styles.label}>Responses</Text>
      <Text style={styles.number}>{profile.total_responses}</Text>
      <Text style={styles.detail}>{profile.successful_responses} successful</Text>
    </GlassSurface>
    <GlassSurface variant="card" tone="mint" style={[styles.panel, styles.metric]}>
      <Text accessibilityRole="header" style={styles.label}>Avg. reply</Text>
      <Text style={styles.number}>{profile.average_reply_minutes_30d ?? '—'}
        {profile.average_reply_minutes_30d != null && <Text style={styles.detail}> min</Text>}
      </Text>
      <Text style={styles.detail}>Last 30 days</Text>
    </GlassSurface>
    </View>
    <GuardianCredentials certificateType={profile.certificate_type} session={session} active={active}
      offline={offline} reduced={reduced} openApplication={() => router.push('/(online)/guardian-status')} />
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  panel: { borderRadius: 28, padding: 20, gap: 10 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 17 },
  label: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14 },
  detail: { flexShrink: 1, color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 17 },
  segment: { flexDirection: 'row', padding: 3, borderRadius: 24, backgroundColor: authColors.soft, gap: 3 },
  option: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: '#fff' },
  unselectedText: { color: authColors.muted },
  radiusOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  radius: { minHeight: 44, minWidth: 56, borderRadius: 24, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#FFFFFF' },
  radiusSelected: { backgroundColor: '#F9D8CA', borderColor: '#F2C5B3' },
  radiusText: { color: '#822C1C' },
  pair: { flexDirection: 'row', gap: 10 },
  metric: { flex: 1, minWidth: 0, minHeight: 134 },
  countBadge: { minWidth: 25, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 16, overflow: 'hidden',
    color: '#fff', backgroundColor: authColors.red, textAlign: 'center', fontFamily: authFonts.bold, fontSize: 12 },
  distanceBadge: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 18, overflow: 'hidden',
    backgroundColor: '#fff', color: authColors.red, fontFamily: authFonts.bold, fontSize: 12 },
  alertTitle: { fontFamily: authFonts.heading, fontSize: 22, lineHeight: 26, color: authColors.ink },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  art: { width: 48, height: 48 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  number: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 40, lineHeight: 44 },
});
