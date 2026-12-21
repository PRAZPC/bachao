import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { activityShine, activityWave, useActivityClock } from './activityMotion';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { ReporterActivity } from '../../app/services/api/sos.service';

const weekdays = [
  ['M', 'Monday'], ['T', 'Tuesday'], ['W', 'Wednesday'], ['T', 'Thursday'],
  ['F', 'Friday'], ['S', 'Saturday'], ['S', 'Sunday'],
];
const badges = [
  { name: 'First responder', image: require('../../assets/images/home/badge-first-responder.webp') },
  { name: 'Neighbour', image: require('../../assets/images/home/badge-neighbour.webp') },
  { name: 'Prepared', image: require('../../assets/images/home/badge-prepared.webp') },
];

function Metric({ label, value, unit, tone = 'white', inline = false }: {
  label: string; value: number | null; unit?: string; inline?: boolean; tone?: 'white' | 'lavender' | 'mint' | 'sand';
}) {
  return (
    <View style={[styles.card, styles.metric, styles[tone], inline && styles.inlineMetric]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.number, inline && styles.inlineNumber]}>{value ?? '\u2014'}{value !== null && unit && <Text style={styles.unit}>{' ' + unit}</Text>}</Text>
    </View>
  );
}

type Motion = { time: ReturnType<typeof useActivityClock>; reduced: boolean };

function ReportSegment({ filled, index, motion }: { filled: boolean; index: number; motion: Motion }) {
  const width = useSharedValue(0);
  const opacity = useAnimatedStyle(() => ({
    opacity: motion.reduced || filled ? 1 : 1 - 0.55 * activityWave(motion.time.value, 2600, Math.max(0, index - 3) * 300),
  }));
  const shine = useAnimatedStyle(() => ({
    transform: [{ translateX: activityShine(motion.time.value, index) * width.value }],
  }));
  const gradient = 'activity-shine-' + index;
  return <Animated.View style={[styles.segment, filled && styles.filledSegment, opacity]}
    onLayout={filled && !motion.reduced ? event => { width.value = event.nativeEvent.layout.width; } : undefined}>
    {filled && !motion.reduced && (
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, shine]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={gradient} x2="100%" y2="15%">
              <Stop offset="30%" stopColor="#fff" stopOpacity={0} />
              <Stop offset="50%" stopColor="#fff" stopOpacity={0.6} />
              <Stop offset="70%" stopColor="#fff" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={'url(#' + gradient + ')'} />
        </Svg>
      </Animated.View>
    )}
  </Animated.View>;
}

function ReportsCard({ count, motion }: { count: number; motion: Motion }) {
  return (
    <View style={[styles.card, styles.lavender]}>
      <View style={styles.heading}>
        <Text style={styles.label}>Reports sent</Text>
        <Text style={styles.pill}>This year</Text>
      </View>
      <Text style={styles.number}>{count}</Text>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.segments}>
        {Array.from({ length: 8 }, (_, index) => (
          <ReportSegment key={index} index={index} filled={index < count} motion={motion} />
        ))}
      </View>
    </View>
  );
}

function ChartHatch() {
  return (
    <View pointerEvents="none" style={styles.hatch}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="activity-chart-hatch" width={8} height={8} patternUnits="userSpaceOnUse">
            <Path d="M-2 2L2-2M0 8L8 0M6 10L10 6" stroke="#111113" strokeOpacity={0.07} strokeWidth={3} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#activity-chart-hatch)" />
      </Svg>
    </View>
  );
}

function WeekColumn({ day, index, maximum, motion }: {
  day: ReporterActivity['week'][number]; index: number; maximum: number; motion: Motion;
}) {
  const bob = useAnimatedStyle(() => ({
    transform: [{ translateY: motion.reduced ? 0 : -3 * activityWave(motion.time.value, 3800, -(index + 1) * 450) }],
  }));

  const [initial, name] = weekdays[index];
  const reports = day.reports + (day.reports === 1 ? ' report' : ' reports');
  const replies = day.replies + (day.replies === 1 ? ' received a reply' : ' received replies');
  return <View style={styles.column} accessible accessibilityLabel={name + ', ' + reports + ', ' + replies}>
    <Animated.View style={[styles.bars, bob]}>
      <View style={[styles.bar, styles.reports, { height: day.reports / maximum * 126 }]} />
      <View style={[styles.bar, styles.replies, { height: day.replies / maximum * 126 }]} />
      <ChartHatch />
    </Animated.View>
    <Text style={styles.day}>{initial}</Text>
  </View>;
}

function WeekChart({ week, motion }: { week: ReporterActivity['week']; motion: Motion }) {
  const maximum = Math.max(1, ...week.map(day => day.reports + day.replies));
  return (
    <View style={[styles.card, styles.white]}>
      <View style={styles.heading}>
        <Text style={styles.label} accessibilityLabel="Statistics. Replies are grouped by the day the report was sent.">Statistics</Text>
        <Text style={styles.pill}>This week</Text>
      </View>
      <View style={styles.chart}>
        {week.map((day, index) => (
          <WeekColumn key={index} day={day} index={index} maximum={maximum} motion={motion} />
        ))}
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendItem}>{'\u25cf'} Reports</Text>
        <Text style={styles.legendItem}>{'\u25cf'} Replies</Text>
      </View>
    </View>
  );
}

function ActivityBadge({ badge, index, motion }: { badge: typeof badges[number]; index: number; motion: Motion }) {
  const bob = useAnimatedStyle(() => ({
    transform: [{ translateY: motion.reduced ? 0 : -3 * activityWave(motion.time.value, 4000, -index * 1300) }],
  }));
  return <Animated.View accessible accessibilityLabel={badge.name + ', unavailable'} style={[styles.badge, bob]}>
    <Image source={badge.image} style={styles.badgeImage} resizeMode="contain" />
    <Text style={styles.badgeName}>{badge.name}</Text>
  </Animated.View>;
}

export function ActivityCards({ data, reduced }: { data: ReporterActivity; reduced: boolean }) {
  const time = useActivityClock(reduced);
  const motion = { time, reduced };
  return (
    <View style={styles.cards}>
      <ReportsCard count={data.reports_this_year} motion={motion} />
      <View style={styles.pair}>
        <Metric label="Avg. reply" value={data.average_reply_minutes} unit="min" tone="mint" />
        <Metric label="Safe streak" value={data.days_since_last_report} unit="days" tone="sand" />
      </View>
      <WeekChart week={data.week} motion={motion} />
      <View style={styles.pair}>
        <Metric label="Neighbours helped" value={data.neighbours_helped} tone="sand" />
        <View style={[styles.card, styles.metric, styles.lavender]}>
          <Text style={styles.label}>Prepared</Text>
          <View accessible accessibilityLabel="Prepared score unavailable" style={styles.ring}>
            <Text style={styles.ringValue}>{'—'}</Text>
          </View>
        </View>
      </View>
      <Metric label="Guardians met" value={data.guardians_met} tone="sand" inline />
      <View style={[styles.card, styles.white]}>
        <Text style={styles.label}>Badges</Text>
        <View style={styles.badges}>
          {badges.map((badge, index) => <ActivityBadge key={badge.name} badge={badge} index={index} motion={motion} />)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: 10 },
  card: { borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', padding: 16 },
  metric: { flex: 1 },
  inlineMetric: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inlineNumber: { fontSize: 34, lineHeight: 36, marginTop: 0 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 6, borderColor: 'rgba(14,143,126,0.15)',
    alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  ringValue: { ...StyleSheet.absoluteFillObject, textAlign: 'center', textAlignVertical: 'center',
    color: authColors.ink, backgroundColor: '#fff', borderRadius: 28, overflow: 'hidden', lineHeight: 52, fontFamily: authFonts.bold },
  segments: { flexDirection: 'row', gap: 5, marginTop: 12 },
  segment: { flex: 1, height: 26, borderRadius: 9, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.2)', borderStyle: 'dashed' },
  filledSegment: { backgroundColor: '#F0A08A', borderWidth: 0 },
  badges: { flexDirection: 'row', gap: 10, marginTop: 12 },
  badge: { flex: 1, borderRadius: 20, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4, gap: 8 },
  badgeImage: { width: '100%', maxWidth: 68, height: 68, opacity: 0.55 },
  badgeName: { fontFamily: authFonts.bold, fontSize: 12.5, textAlign: 'center', color: authColors.ink },
  pair: { flexDirection: 'row', gap: 10 },
  white: { backgroundColor: 'rgba(255,255,255,0.68)' },
  lavender: { backgroundColor: 'rgba(230,228,250,0.62)' },
  mint: { backgroundColor: 'rgba(214,240,230,0.62)' },
  sand: { backgroundColor: 'rgba(250,236,208,0.64)' },
  label: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 13 },
  number: { color: authColors.ink, fontFamily: authFonts.wordmark, fontSize: 46, lineHeight: 46, letterSpacing: -2.3, marginTop: 14 },
  unit: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 14, letterSpacing: 0 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { color: authColors.ink, overflow: 'hidden', backgroundColor: authColors.soft, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4, fontFamily: authFonts.bold, fontSize: 11 },
  chart: { flexDirection: 'row', gap: 8, marginTop: 12 },
  column: { flex: 1, alignItems: 'stretch', gap: 6 },
  bars: { height: 130, gap: 2, flexDirection: 'column-reverse' },
  hatch: { flex: 1, borderRadius: 9, overflow: 'hidden' },
  bar: { borderRadius: 9 },
  reports: { backgroundColor: '#B9CBD3' },
  replies: { backgroundColor: '#F7B8CB' },
  day: { textAlign: 'center', fontFamily: authFonts.semibold, fontSize: 10, color: authColors.muted },
  legend: { flexDirection: 'row', gap: 8, marginTop: 12 },
  legendItem: { flex: 1, textAlign: 'center', overflow: 'hidden', backgroundColor: authColors.soft, borderRadius: 99, padding: 8, fontFamily: authFonts.semibold, fontSize: 11.5, color: authColors.ink },
});
