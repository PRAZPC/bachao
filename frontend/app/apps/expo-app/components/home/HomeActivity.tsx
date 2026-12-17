import { useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Rect, LinearGradient, Stop } from 'react-native-svg';

import { ActivityCards } from './ActivityCards';
import { AuthReveal } from '../auth/AuthReveal';
import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import { SOSService } from '../../app/services/api/sos.service';
import { ActivityHistory, activityFilters, type ActivityFilter } from './ActivityHistory';

const color = 'rgba(255,255,255,0.68)';

export function HomeActivity({ active = true, offline, animateEntrance = true, reduced }: {
  active?: boolean; offline: boolean; animateEntrance?: boolean; reduced: boolean;
}) {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const [filter, setFilter] = useState<ActivityFilter>('All');
  const query = useQuery({
    queryKey: ['reporter-activity', session],
    queryFn: () => SOSService.getActivity(),
    enabled: active && !offline,
    retry: false,
  });
  const bottom = Math.max(22, insets.bottom + 8);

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
            {activityFilters.map(item => (
              <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: filter === item }}
                onPress={() => setFilter(item)}>
                <View style={[styles.chip, item === filter && styles.selected]}>
                  <Text style={[styles.chipText, item === filter && styles.selectedText]}>{item}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </AuthReveal>
        {query.data && <AuthReveal active reduced={reduced || !animateEntrance} delay={100} duration={550}>
          <ActivityCards data={query.data} reduced={reduced || !active} />
        </AuthReveal>}
        <ActivityHistory key={session} reports={query.data?.recent} filter={filter} offline={offline}
          failed={query.isError} retry={() => { void query.refetch(); }} />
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
});
