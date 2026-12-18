import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';
import { useReducedMotion } from 'react-native-reanimated';
import { TrackingDrawer } from './ReportSheet';

const quickDetails = {
  medical: ['Awake', 'Not breathing', 'Bleeding', 'Not alone'],
  accident: ['Injured', 'Trapped', 'Vehicle on fire', 'Not alone'],
  fire: ['People inside', 'Spreading', 'Heavy smoke', 'Gas smell'],
  crime: ['Armed', 'Still here', 'Injured', 'Not alone'],
  disaster: ['People trapped', 'Injured', 'Road blocked', 'Not alone'],
  other: ['Injured', 'Unsafe', 'Not alone', 'Urgent'],
} as const;

export type ReviewCategory = keyof typeof quickDetails;
export const REVIEW_NOTE_LIMIT = 300;

type Summary = { caption: string; value: string; detail: string };

export function ReviewAndSendPanel({
  bottom, title, category, image, note, selected, location, delivery, busy, onBack, onChange,
  onNote, onToggle, onHeightChange, children,
}: {
  bottom: number; title: string; category: ReviewCategory; image: ImageSourcePropType;
  note: string; selected: readonly string[]; location: Summary; delivery: Summary; busy: boolean;
  onBack: () => void; onChange: () => void; onNote: (text: string) => void;
  onToggle: (value: string) => void; onHeightChange: (height: number) => void; children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <TrackingDrawer bottom={bottom} reduced={reduced} onHeightChange={onHeightChange} enabled={!busy} gripName="review">
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy}
            onPress={onBack} style={styles.back}>
            <HomeIcon name="back" />
          </Pressable>
          <Image source={image} resizeMode="contain" fadeDuration={0} style={styles.art} />
          <View style={styles.heading}>
            <Text style={styles.caption}>You’re reporting</Text>
            <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{title}</Text>
          </View>
          <Pressable accessibilityRole="button" disabled={busy} onPress={onChange} style={styles.change}>
            <Text style={styles.changeLabel}>Change</Text>
          </Pressable>
        </View>

        <TextInput accessibilityLabel="Add details (optional)" placeholder="Add details (optional)"
          placeholderTextColor={authColors.muted} style={styles.input} editable={!busy}
          value={note} onChangeText={onNote} maxLength={REVIEW_NOTE_LIMIT} returnKeyType="done" />
        <View style={styles.chips}>
          {quickDetails[category].map(item => {
            const active = selected.includes(item);
            return (
              <Pressable key={item} accessibilityRole="checkbox" aria-checked={active} accessibilityState={{ checked: active, disabled: busy }}
                disabled={busy} onPress={() => onToggle(item)} style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipLabel, active && styles.chipActiveLabel]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.summary}>
          {[location, delivery].map((item, index) => (
            <View key={item.caption} style={[styles.summaryCell, index === 1 && styles.summaryDivider]}>
              <Text style={styles.summaryCaption}>{item.caption}</Text>
              <Text style={styles.summaryValue} numberOfLines={2}>{item.value}</Text>
              <Text style={styles.summaryDetail}>{item.detail}</Text>
            </View>
          ))}
        </View>

        <View style={styles.tip}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%">
              <Defs><LinearGradient id="review-tip" x2="100%" y2="100%">
                <Stop offset="0" stopColor="#FCE8DB" />
                <Stop offset="1" stopColor="#F7EFDD" />
              </LinearGradient></Defs>
              <Rect width="100%" height="100%" fill="url(#review-tip)" />
            </Svg>
          </View>
          <Text style={styles.tipTitle}>While you wait</Text>
          <Text style={styles.tipBody}>Keep your phone nearby so you can receive updates.</Text>
        </View>

        <View style={styles.actions}>{children}</View>
    </TrackingDrawer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, marginBottom: 10 },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  art: { width: 60, height: 60 },
  heading: { flex: 1, minWidth: 0 },
  caption: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 20, lineHeight: 23 },
  change: { minHeight: 46, paddingHorizontal: 17, justifyContent: 'center', borderRadius: 23,
    backgroundColor: authColors.soft },
  changeLabel: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14 },
  input: { height: 52, paddingHorizontal: 16, borderRadius: 16, marginBottom: 8, borderWidth: 1,
    borderColor: authColors.line, backgroundColor: '#fff', fontFamily: authFonts.body, color: authColors.ink, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  chip: { minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: authColors.line,
    paddingHorizontal: 10, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.72)' },
  chipActive: { backgroundColor: '#FBE4D8', borderColor: '#F2C5B3' },
  chipLabel: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 13 },
  chipActiveLabel: { color: '#A8301A' },
  summary: { flexDirection: 'row', minHeight: 86, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1, borderColor: authColors.line, marginBottom: 10, overflow: 'hidden' },
  summaryCell: { flex: 1, paddingVertical: 11, paddingHorizontal: 14 },
  summaryDivider: { borderLeftWidth: 1, borderLeftColor: authColors.line },
  summaryCaption: { fontFamily: authFonts.semibold, fontSize: 11.5, color: authColors.muted, marginBottom: 3 },
  summaryValue: { fontFamily: authFonts.bold, fontSize: 16, lineHeight: 19, color: authColors.ink },
  summaryDetail: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 16, marginTop: 3 },
  tip: { minHeight: 93, paddingHorizontal: 16, paddingVertical: 13, justifyContent: 'center',
    borderRadius: 22, overflow: 'hidden', backgroundColor: '#FCE8DB' },
  tipTitle: { color: '#A8501F', fontFamily: authFonts.bold, fontSize: 11, lineHeight: 16,
    letterSpacing: 0.66, textTransform: 'uppercase' },
  tipBody: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 14.5, lineHeight: 20, marginTop: 5 },
  actions: { marginTop: 14, gap: 8 },
});
