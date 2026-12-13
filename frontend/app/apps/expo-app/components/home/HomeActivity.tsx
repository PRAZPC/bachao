import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Rect, LinearGradient, Stop } from 'react-native-svg';

import ActiveReporterSos from '../ActiveReporterSos';
import RecoveredSmsReceipt from '../RecoveredSmsReceipt';
import { ActivityCards } from './ActivityCards';
import { AuthReveal } from '../auth/AuthReveal';
import { authColors, authFonts } from '../../app/config/authTheme';
import { homeCategories } from '../../app/data/homeEmergencies';
import { useNetworkStatus } from '../../app/hooks/useNetworkStatus';
import { SOSService, type ReporterActivityEntry, type ReporterActivity, type ActiveReporterReport } from '../../app/services/api/sos.service';
import { getIncidentType } from '../../app/utils/smsEncoder';

const filters = ['All', 'Medical', 'Accident', 'Fire'] as const;
const color = 'rgba(255,255,255,0.68)';

function reportStatus(report: ReporterActivityEntry) {
  if (report.status === 'resolved') return 'Closed';
  if (report.status === 'cancelled') return 'Cancelled';
  return report.status === 'in_progress' ? 'In progress' : 'Active';
}

export function HomeActivity({ active = true, animateEntrance = true, reduced, onResume }: {
  active?: boolean; animateEntrance?: boolean; reduced: boolean; onResume: (report: ActiveReporterReport) => void;
}) {
  const insets = useSafeAreaInsets();
  const { canReachInternet } = useNetworkStatus();
  const [filter, setFilter] = useState<typeof filters[number]>('All');
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<ReporterActivity | null>(null);
  const [failed, setFailed] = useState(false);
  const bottom = Math.max(22, insets.bottom + 8);

  useFocusEffect(useCallback(() => {
    if (!active) return;
    let current = true;
    setFailed(false);
    if (canReachInternet) {
      void SOSService.getActivity()
        .then(result => { if (current) setData(result); })
        .catch(() => { if (current) setFailed(true); });
    }
    return () => { current = false; };
  }, [active, attempt, canReachInternet]));

  const reports = data?.recent.filter(report => filter === 'All' || filter === report.type);
  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs><LinearGradient id="activity-bg" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#F7F5F0" stopOpacity={0.5} />
            <Stop offset="28%" stopColor="#F7F5F0" stopOpacity={0.12} />
            <Stop offset="55%" stopColor="#F7F5F0" stopOpacity={0} />
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill="url(#activity-bg)" />
        </Svg>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: Math.max(60, insets.top + 18), paddingBottom: bottom + 98 }]}
        showsVerticalScrollIndicator={false}>
        <AuthReveal active reduced={reduced || !animateEntrance} delay={0} duration={550}>
          <Text accessibilityRole="header" style={styles.title}>Activity</Text>
        </AuthReveal>
        <AuthReveal active reduced={reduced || !animateEntrance} delay={60} duration={550}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {filters.map(item => (
              <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: filter === item }}
                onPress={() => setFilter(item)}>
                <View style={[styles.chip, item === filter && styles.selected]}>
                  <Text style={[styles.chipText, item === filter && styles.selectedText]}>{item}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </AuthReveal>
        {data && <AuthReveal active reduced={reduced || !animateEntrance} delay={100} duration={550}>
          <ActivityCards data={data} reduced={reduced || !active} />
        </AuthReveal>}
        <Text accessibilityRole="header" style={styles.recent}>Recent</Text>
        {(!canReachInternet || failed) && (
          <View style={styles.notice}>
            <Text style={styles.copy}>{canReachInternet ? 'Could not load activity.' : 'Reconnect to see your activity.'}</Text>
            {canReachInternet && <Pressable accessibilityRole="button" onPress={() => setAttempt(value => value + 1)}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>}
          </View>
        )}
        {canReachInternet && !failed && !data && <Text style={styles.copy}>Loading activity...</Text>}
        {!!reports?.length && (
          <View style={styles.list}>
            {reports.map(report => {
              const category = homeCategories.find(item => getIncidentType(item.code).apiType === report.type);
              return (
                <View key={report.reference} style={styles.row}>
                  {category && <Image source={category.image} resizeMode="contain" style={styles.photo} />}
                  <View style={styles.details}>
                    <Text style={styles.label}>{category?.title || report.type} · {report.reference.slice(0, 8).toUpperCase()}</Text>
                    <Text style={styles.copy}>
                      {new Date(report.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      {' \u00b7 '}{reportStatus(report)}
                      {report.reply_minutes === null ? '' : ' \u00b7 ' + report.reply_minutes + ' min reply'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        {data && !reports?.length && <Text style={styles.copy}>No reports to show.</Text>}
        <ActiveReporterSos online={canReachInternet && active} onResume={onResume} />
        <RecoveredSmsReceipt online={canReachInternet && active} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFillObject, zIndex: 8 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 14 },
  title: { alignSelf: 'flex-start', fontFamily: authFonts.heading, fontSize: 28, lineHeight: 30, color: authColors.ink,
    paddingVertical: 8, paddingHorizontal: 18, marginBottom: 14, marginLeft: 2, borderRadius: 22, overflow: 'hidden', backgroundColor: color },
  filters: { gap: 8, paddingBottom: 4, marginBottom: 12 },
  chip: { minHeight: 38, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', backgroundColor: color, justifyContent: 'center', paddingHorizontal: 16 },
  selected: { backgroundColor: '#F9D8CA', borderColor: '#F2C5B3' },
  chipText: { fontFamily: authFonts.semibold, fontSize: 13, color: authColors.ink },
  selectedText: { color: '#822C1C' },
  recent: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, marginTop: 18, marginBottom: 10,
    marginLeft: 4, borderRadius: 14, overflow: 'hidden', backgroundColor: color, color: authColors.muted,
    textTransform: 'uppercase', letterSpacing: 0.72, fontFamily: authFonts.bold, fontSize: 12 },
  list: { borderRadius: 24, overflow: 'hidden', backgroundColor: color, borderWidth: 1, borderColor: authColors.line },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16,
    minHeight: 66, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: authColors.line },
  photo: { width: 54, height: 54 },
  details: { flex: 1 },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  copy: { fontFamily: authFonts.body, fontSize: 12, color: authColors.muted, marginTop: 3 },
  notice: { padding: 14, backgroundColor: color, borderRadius: 20, marginBottom: 12 },
  retry: { color: authColors.red, fontFamily: authFonts.bold, marginTop: 8 },
});
