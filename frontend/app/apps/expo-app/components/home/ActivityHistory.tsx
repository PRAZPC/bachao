import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authColors, authFonts } from '../../app/config/authTheme';
import { homeCategories } from '../../app/data/homeEmergencies';
import type { ReporterActivityEntry } from '../../app/services/api/sos.service';
import { getIncidentType } from '../../app/utils/smsEncoder';

export const activityFilters = ['All', 'Marked safe', 'Closed elsewhere', 'Cancelled'] as const;
export type ActivityFilter = typeof activityFilters[number];

export function reportStatus(report: ReporterActivityEntry) {
  if (report.status === 'cancelled') return 'Cancelled';
  if (report.status === 'resolved') {
    if (report.resolution_source === 'reporter') return 'Marked safe by you';
    if (report.resolution_source === 'responder') return 'Closed elsewhere';
    return 'Closed';
  }
  return report.status === 'in_progress' ? 'In progress' : 'Active';
}

function reportDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function ActivityHistory({ reports, filter, offline, failed, retry }: {
  reports: ReporterActivityEntry[] | undefined;
  filter: ActivityFilter;
  offline: boolean;
  failed: boolean;
  retry: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const shown = reports?.filter(report => filter === 'All' || reportStatus(report).startsWith(filter));

  return (
    <>
      {(offline || failed) && (
        <View style={[styles.notice, !offline && styles.error]}>
          <Feather size={17} name={offline ? 'wifi-off' : 'alert-triangle'} color={offline ? '#6B4700' : '#8A2412'} />
          <Text accessibilityLiveRegion="polite" style={[styles.noticeCopy, !offline && styles.errorText]}>
            {offline ? reports ? 'You’re offline. Showing saved history.' : 'You’re offline. Reconnect to see your history.' :
              'Couldn’t load history.'}
          </Text>
          {!offline && <Pressable accessibilityRole="button" onPress={retry} style={styles.retryAction}>
            <Text style={styles.retry}>Retry</Text>
          </Pressable>}
        </View>
      )}
      <Text accessibilityRole="header" style={styles.recent}>Recent</Text>
      {!reports && !offline && !failed && <View accessible accessibilityLabel="Loading history" style={styles.list}>
        {[0, 1, 2].map(item => <View key={item} style={styles.skeleton} />)}
      </View>}
      {!!shown?.length && (
        <View style={styles.list}>
          {shown.map(report => {
            const category = homeCategories.find(item => getIncidentType(item.code).apiType === report.type);
            const status = reportStatus(report);
            const open = expanded === report.reference;
            const date = reportDate(report.closed_at || report.created_at);
            return (
              <View key={report.reference}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                  onPress={() => setExpanded(open ? null : report.reference)} style={styles.row}>
                  {category && <View style={styles.photo}>
                    <Image source={category.image} resizeMode="contain" style={styles.art} />
                  </View>}
                  <View style={styles.details}>
                    <Text style={styles.label}>{category?.title || report.type} · {report.reference.slice(0, 8).toUpperCase()}</Text>
                    <Text style={styles.copy}>{date} · {status}</Text>
                  </View>
                  {report.status !== 'active' && report.status !== 'in_progress' && (
                    <Text style={[styles.tag, status === 'Marked safe by you' && styles.safeTag]}>
                      {status === 'Marked safe by you' ? 'Marked safe' : status === 'Closed elsewhere' ? 'Closed' : status}
                    </Text>
                  )}
                </Pressable>
                {open && <View style={styles.detail}>
                  <Text style={styles.copy}>Reported {reportDate(report.created_at)} · {status}</Text>
                  {report.reply_minutes !== null && <Text style={styles.copy}>{report.reply_minutes} min reply</Text>}
                </View>}
              </View>
            );
          })}
        </View>
      )}
      {reports && !shown?.length && <View style={styles.row}>
        <View style={styles.details}>
          <Text style={styles.label}>{reports.length ? 'No reports match this filter' : 'No reports yet'}</Text>
          <Text style={styles.copy}>{reports.length ? 'Choose another filter to see more reports.' : 'Your history appears here after your first report.'}</Text>
        </View>
      </View>}
    </>
  );
}

const styles = StyleSheet.create({
  recent: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, marginTop: 18, marginBottom: 10,
    marginLeft: 4, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFFAD', color: authColors.muted,
    textTransform: 'uppercase', letterSpacing: 0.72, fontFamily: authFonts.bold, fontSize: 12 },
  list: { gap: 10 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, minHeight: 62,
    borderWidth: 1, borderColor: authColors.line, borderRadius: 22, backgroundColor: '#FFFFFFBF' },
  photo: { width: 54, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFEDE8' },
  art: { width: 50, height: 50 },
  details: { flex: 1, minWidth: 0 },
  label: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  copy: { fontFamily: authFonts.body, fontSize: 12, color: authColors.muted, marginTop: 3 },
  detail: { backgroundColor: '#FFFFFFA6', marginTop: 4, borderRadius: 14, padding: 10 },
  tag: { fontFamily: authFonts.bold, fontSize: 11, color: '#8A5A00', backgroundColor: '#FDF1D8', borderRadius: 20,
    overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3 },
  safeTag: { color: '#0A6B5E', backgroundColor: '#E4F5F1' },
  notice: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, backgroundColor: '#FDF1D8', borderRadius: 16, marginTop: 12 },
  noticeCopy: { flex: 1, color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 12.5 },
  error: { backgroundColor: '#FBE1DA' },
  errorText: { color: '#8A2412' },
  retryAction: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  retry: { color: '#8A2412', fontFamily: authFonts.bold, textDecorationLine: 'underline' },
  skeleton: { height: 62, borderRadius: 20, backgroundColor: '#FFFFFFB3' },
});
