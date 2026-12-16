import { useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import { GuardiansService } from '../../app/services/api/guardians.service';
import { SOSService } from '../../app/services/api/sos.service';
import type { UserProfile } from '../../app/services/api/types';
import { UserService } from '../../app/services/api/user.service';
import type { CachedLocation } from '../../app/services/locationService';
import { getForwardingReceiver } from '../../app/utils/smsEncoder';
import { AuthReveal } from '../auth/AuthReveal';
import { ProfileCards } from './ProfileCards';
import { ProfilePreferences } from './ProfilePreferences';
import { ContactsSheet } from './ContactsSheet';
import { MedicalIdSheet } from './MedicalIdSheet';
import { useOwnPhoto } from './useOwnPhoto';

const sampleProfile = {
  name: 'Anisha Rai',
  location: 'Thamel, Kathmandu',
  verified: true,
  avatar: require('../../assets/images/profile/avatar-anisha.webp'),
  reports: 3,
  guardiansMet: 2,
  safeDays: 128,
  blood: 'O+',
  allergies: 'Penicillin',
  conditions: 'None',
  medicalShared: true,
  contactCount: 3,
  contactPhotos: [
    require('../../assets/images/profile/contact-1.webp'),
    require('../../assets/images/profile/contact-2.webp'),
    require('../../assets/images/profile/contact-3.webp'),
  ],
  nearby: { count: 12, radius_km: 2 },
};

export function ProfileTab({ top, bottom, reduced, active = true, animateEntrance = true, location, offline, demo = false, onOpenAccount, onSignOut, onRefreshLocation }: {
  top: number; bottom: number; reduced: boolean; active?: boolean; animateEntrance?: boolean; location: CachedLocation | null; offline: boolean; demo?: boolean;
  onOpenAccount: () => void; onSignOut: () => void; onRefreshLocation: () => void;
}) {
  const session = useSyncExternalStore(ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion);
  const queryClient = useQueryClient();
  const profileKey = ['profile', 'user', session] as const;
  const [medicalOpen, setMedicalOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [photoAttempt, setPhotoAttempt] = useState(0);
  const userQuery = useQuery({
    queryKey: profileKey,
    queryFn: () => UserService.getUserProfile(),
    retry: false,
    enabled: active && !offline && !demo,
  });
  const contacts = useQuery({
    queryKey: ['profile', 'contacts', session],
    queryFn: () => UserService.getEmergencyContacts(),
    retry: false,
    enabled: active && !offline && !demo && !!userQuery.data && !contactsOpen,
  });
  const activity = useQuery({
    queryKey: ['profile', 'activity', session],
    queryFn: () => SOSService.getActivity(),
    retry: false,
    enabled: active && !offline && !demo && !!userQuery.data,
  });
  const latitude = location ? Number(location.latitude.toFixed(2)) : null;
  const longitude = location ? Number(location.longitude.toFixed(2)) : null;
  const nearby = useQuery({
    queryKey: ['profile', 'nearby', session, latitude, longitude],
    queryFn: () => {
      if (latitude === null || longitude === null) throw new Error('Location unavailable');
      return GuardiansService.getNearbyCount(latitude, longitude);
    },
    retry: false,
    enabled: active && !offline && !demo && !!userQuery.data && !!location,
  });
  const user = userQuery.data;
  const nearbyMessage = offline ? 'Reconnect to check nearby guardians' :
    !location ? 'Location unavailable' :
      nearby.isError ? 'Couldn’t check nearby guardians' : 'Checking nearby guardians…';
  const retryNearby = offline ? undefined : !location ? onRefreshLocation :
    nearby.isError ? () => { void nearby.refetch(); } : undefined;
  const photo = useOwnPhoto('photo', demo ? undefined : user?.id, photoAttempt);
  const place = location
    ? [...new Set([location.area, location.city].filter(Boolean))].join(', ') || location.address
    : '';

  return <View style={styles.screen}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs><LinearGradient id="profile-map-tint" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#F7F5F0" stopOpacity={0.5} />
          <Stop offset="28%" stopColor="#F7F5F0" stopOpacity={0.12} />
          <Stop offset="55%" stopColor="#F7F5F0" stopOpacity={0} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#profile-map-tint)" />
      </Svg>
    </View>
    <ScrollView accessibilityLabel="Profile tab" showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={0} duration={800}>
        <Text accessibilityRole="header" style={styles.title}>Profile</Text>
      </AuthReveal>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={70} duration={800}>
        {!demo && (offline || userQuery.isPending) && <View style={styles.banner}>
          {!offline && <ActivityIndicator color="#6B4700" />}
          <Text accessibilityLiveRegion="polite" style={styles.bannerText}>{offline
            ? user ? 'You’re offline. Showing saved details.' : 'You’re offline. Reconnect to see your profile.'
            : 'Loading your profile…'}</Text>
        </View>}
        {!demo && !offline && photo.status === 'error' && <View style={styles.banner}>
          <Text style={styles.bannerText}>Couldn’t load your photo.</Text>
          <Pressable accessibilityRole="button" onPress={() => setPhotoAttempt(value => value + 1)}>
            <Text style={styles.retry}>Retry</Text>
          </Pressable>
        </View>}
        {demo ? <ProfileCards {...sampleProfile} /> : user ? (
          <ProfileCards name={user.name} verified={user.is_verified}
            location={place || 'Location unavailable'} avatar={photo.status === 'ready' ? { uri: photo.uri } : undefined}
            reports={activity.data?.reports_this_year} guardiansMet={activity.data?.guardians_met}
            safeDays={activity.data?.days_since_last_report} blood={user.blood_group}
            allergies={user.medical_allergies ?? undefined} conditions={user.medical_conditions ?? undefined}
            onMedicalId={() => setMedicalOpen(true)}
            onContacts={() => setContactsOpen(true)}
            contactCount={contacts.data?.contacts.length ?? Number(!!(user.emergency_contact_name || user.emergency_contact_phone))}
            nearby={nearby.data} nearbyMessage={nearbyMessage} onRetryNearby={retryNearby} onOpenAccount={onOpenAccount} />
        ) : !offline && userQuery.isError && (
          <View style={styles.notice}>
            <Pressable accessibilityRole="button" onPress={() => void userQuery.refetch()}>
              <Text style={styles.error}>Could not load your profile. Try again.</Text>
            </Pressable>
          </View>
        )}
      </AuthReveal>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={140} duration={800}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>Preferences</Text>
      </AuthReveal>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={210} duration={800}>
        <ProfilePreferences demo={demo} smsConfigured={!!getForwardingReceiver()} reduced={reduced} onSignOut={onSignOut} />
      </AuthReveal>
    </ScrollView>
    {contactsOpen && user && <ContactsSheet key={session} session={session} offline={offline}
      reduced={reduced} onClose={() => setContactsOpen(false)} />}
    {medicalOpen && user && <MedicalIdSheet key={session} details={user} offline={offline} reduced={reduced}
      onClose={() => setMedicalOpen(false)} onSave={details => {
        if (session === ApiClient.getSessionVersion()) {
          queryClient.setQueryData<UserProfile>(profileKey, current => current ? { ...current, ...details } : current);
        }
      }} />}
  </View>;
}

const label = {
  alignSelf: 'flex-start',
  borderColor: 'rgba(255,255,255,.75)',
  borderWidth: 1,
  backgroundColor: 'rgba(255,255,255,.56)',
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 14 },
  title: { ...label, borderRadius: 22, paddingVertical: 8, paddingHorizontal: 18,
    fontFamily: authFonts.heading, color: authColors.ink, fontSize: 28, lineHeight: 29,
    letterSpacing: -.98, marginLeft: 2, marginBottom: 14, overflow: 'hidden' },
  sectionTitle: { ...label, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12,
    fontFamily: authFonts.bold, color: authColors.muted, fontSize: 12, lineHeight: 15,
    letterSpacing: .72, textTransform: 'uppercase', marginTop: 28, marginBottom: 10, marginLeft: 4, overflow: 'hidden' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FDF1D8', borderRadius: 16,
    marginBottom: 10, paddingVertical: 10, paddingHorizontal: 12 },
  bannerText: { flex: 1, color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 13 },
  retry: { color: '#6B4700', fontFamily: authFonts.bold, textDecorationLine: 'underline' },
  notice: { backgroundColor: 'rgba(255,255,255,.68)', padding: 16, borderRadius: 24 },
  error: { color: authColors.ink, fontFamily: authFonts.body, fontSize: 15 },
});
