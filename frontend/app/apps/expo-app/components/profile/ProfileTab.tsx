import { GlassBackdrop } from '../ui/GlassBackdrop';
import { GlassSurface } from '../ui/GlassSurface';
import { useRef, useState, useSyncExternalStore } from 'react';
import { BlurTargetView } from 'expo-blur';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { authColors, authFonts } from '../../app/config/authTheme';
import ApiClient from '../../app/services/api/client';
import { GuardiansService } from '../../app/services/api/guardians.service';
import type { UserProfile } from '../../app/services/api/types';
import { UserService } from '../../app/services/api/user.service';
import type { CachedLocation } from '../../app/services/locationService';
import { getForwardingReceiver } from '../../app/utils/smsEncoder';
import { AuthReveal } from '../auth/AuthReveal';
import { ProfileCards } from './ProfileCards';
import { ProfileRoles } from './ProfileRoles';
import { GuardianProfilePanel } from './GuardianProfilePanel';
import { ProfileSwitcher, type ProfileMode } from './ProfileSwitcher';
import { OrganizationProfilePanel } from './OrganizationProfilePanel';
import { OrganizationLogo, organizationLogoKey } from './OrganizationLogo';
import { OrganizationsService, type MyOrganizationResult } from '../../app/services/api/organization.service';
import { guardianProfileKey, organizationProfileKey } from './useRoleApplicationStatus';
import { HomeIcon } from '../home/HomeIcon';
import { ProfilePreferences } from './ProfilePreferences';
import { CreateOrganizationSheet } from './CreateOrganizationSheet';
import { ContactsSheet } from './ContactsSheet';
import { MedicalIdSheet } from './MedicalIdSheet';
import { useOwnPhoto } from './useOwnPhoto';

const sampleProfile = {
  name: 'Anisha Rai',
  location: 'Thamel, Kathmandu',
  verified: true,
  avatar: require('../../assets/images/profile/avatar-anisha.webp'),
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
  const { organizationWorkspace, organizationSection } = useLocalSearchParams<{
    organizationWorkspace?: string; organizationSection?: string;
  }>();
  const returnOrganization = typeof organizationWorkspace === 'string' && /^[1-9]\d*$/.test(organizationWorkspace)
    ? Number(organizationWorkspace) : undefined;
  const profileKey = ['profile', 'user', session] as const;
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [createOrganization, setCreateOrganization] = useState(false);
  const [workspaceConfirmOpen, setWorkspaceConfirmOpen] = useState(false);
  const [selectedMode, setSelectedMode] = useState<{ session: number; mode: ProfileMode; organizationId?: number; routeOrganization?: number } | null>(null);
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
  const guardianQuery = useQuery({
    queryKey: [...guardianProfileKey, session],
    queryFn: GuardiansService.findMyProfile,
    enabled: active && !offline && !!user?.is_verified && !demo,
    retry: false,
  });
  const organizationQuery = useQuery({
    queryKey: [...organizationProfileKey, session, "accounts"],
    queryFn: () => OrganizationsService.getMine(undefined, true),
    enabled: active && !offline && !!user?.is_verified && !demo,
    retry: false,
    refetchInterval: active && !offline && !!user?.is_verified && !demo ? 25_000 : false,
  });
  const defaultOrganization = organizationQuery.data?.organization;
  const guardian = guardianQuery.data;
  const currentSelection = selectedMode?.session === session && selectedMode.routeOrganization === returnOrganization
    ? selectedMode : null;
  const requestedMode = currentSelection?.mode ?? (returnOrganization ? 'organization' : 'personal');
  const requestedOrganization = requestedMode === 'organization' ? currentSelection?.organizationId ?? returnOrganization : undefined;
  const returnToMembers = !currentSelection && organizationSection === 'members';
  const scoped = requestedOrganization !== undefined && requestedOrganization !== defaultOrganization?.id;
  const scopedWorkspace = useQuery({
    queryKey: [...organizationProfileKey, session, requestedOrganization],
    queryFn: () => OrganizationsService.getMine(requestedOrganization),
    enabled: active && !offline && scoped,
    retry: false,
    refetchInterval: active && !offline && scoped ? 10_000 : false,
  });
  const organization = scoped ? scopedWorkspace.isError ? null : scopedWorkspace.data?.organization : defaultOrganization;
  const invitations = organizationQuery.data?.invitations ?? [];
  const organizations = organizationQuery.data?.accounts ?? (defaultOrganization ? [defaultOrganization] : []);
  const guardianPage = requestedMode === 'guardian' && guardian?.is_approved;
  const organizationPage = requestedMode === 'organization';
  const mode = guardianPage ? 'guardian' : organizationPage ? 'organization' : 'personal';
  const logoQuery = useQuery({
    queryKey: organizationLogoKey(session, organization?.id ?? 0),
    queryFn: () => OrganizationsService.getLogo(organization!.id),
    enabled: active && !offline && organizationPage && organization?.stage === 'approved',
    retry: false,
  });
  const logo = logoQuery.isError ? undefined : logoQuery.data?.logo;
  const canSwitch = !!user?.is_verified && (guardian?.is_approved || !!organization || organizationQuery.isSuccess);

  function selectMode(next: ProfileMode, organizationId?: number) {
    setSelectedMode({ session, mode: next, organizationId, routeOrganization: returnOrganization });
    setRolePickerOpen(false);
  }

  const nearbyMessage = offline ? 'Reconnect to check nearby guardians' :
    !location ? 'Location unavailable' :
      nearby.isError ? 'Couldn’t check nearby guardians' : 'Checking nearby guardians…';
  const retryNearby = offline ? undefined : !location ? onRefreshLocation :
    nearby.isError ? () => { void nearby.refetch(); } : undefined;
  const photo = useOwnPhoto('photo', demo ? undefined : user?.id, photoAttempt);
  const place = location
    ? [...new Set([location.area, location.city].filter(Boolean))].join(', ') || location.address
    : '';

  const profileBlurTarget = useRef<View>(null);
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
    <BlurTargetView ref={profileBlurTarget} style={{flex: 1}}>
    <ScrollView key={organizationPage ? requestedOrganization ?? mode : mode} accessibilityLabel="Profile tab" showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={0} duration={800}>
        <GlassSurface variant="card" style={[styles.titleSurface, canSwitch && styles.switcherTitle]}>
          <Text accessibilityRole="header" style={styles.title}>{guardianPage ? 'Guardian' : organizationPage ? 'Organization' : 'Profile'}</Text>
          {canSwitch && <Pressable accessibilityRole="button" accessibilityLabel="Switch profile"
            accessibilityState={{ expanded: rolePickerOpen }} onPress={() => setRolePickerOpen(true)} style={styles.switcher}>
            {organizationPage && organization ? <OrganizationLogo name={organization.name} uri={logo} size={36} /> : photo.status === 'ready'
              ? <Image source={{ uri: photo.uri }} onError={photo.onError} fadeDuration={0} style={styles.switcherPhoto} />
              : <HomeIcon name="profile" color={authColors.muted} />}
            {invitations.length > 0 && <View accessibilityLabel="Pending organization invitation" style={styles.invitationDot} />}
            <ChevronDown size={16} color={authColors.muted} />
          </Pressable>}
        </GlassSurface>
      </AuthReveal>
      {guardianPage ? <GuardianProfilePanel key={session} profile={guardian} session={session}
        active={active} offline={offline} reduced={reduced} area={place} /> : organizationPage ? (
        organization && user ? <OrganizationProfilePanel key={organization.id + ':' + returnToMembers}
          initialSection={returnToMembers ? 'Members' : 'Overview'} organization={organization} logo={logo} userId={user.id}
          session={session} active={active} offline={offline} onLeave={() => selectMode('personal')} onConfirmVisible={setWorkspaceConfirmOpen} /> : <GlassSurface variant="panel" style={styles.notice}>
          <Text style={styles.error}>{offline ? 'Reconnect to open this organization.' :
            scopedWorkspace.isFetching || organizationQuery.isFetching ? 'Loading organization…' : 'This organization is unavailable.'}
          </Text>
          {!offline && scopedWorkspace.isError && <Pressable accessibilityRole="button" onPress={() => void scopedWorkspace.refetch()}>
            <Text style={styles.retry}>Try again</Text>
          </Pressable>}
        </GlassSurface>
      ) : <>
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
        {demo ? <ProfileCards {...sampleProfile} onOpenAccount={onOpenAccount} /> : user ? (
          <ProfileCards name={user.name} verified={user.is_verified}
            location={place || 'Location unavailable'} avatar={photo.status === 'ready' ? { uri: photo.uri } : undefined}
            onAvatarError={photo.status === 'ready' ? photo.onError : undefined}
            blood={user.blood_group}
            allergies={user.medical_allergies ?? undefined} conditions={user.medical_conditions ?? undefined}
            onMedicalId={() => setMedicalOpen(true)}
            onContacts={() => setContactsOpen(true)}
            contactCount={contacts.data?.contacts.length ?? Number(!!(user.emergency_contact_name || user.emergency_contact_phone))}
            nearby={!offline && location && !nearby.isError ? nearby.data : undefined}
            nearbyMessage={nearbyMessage} onRetryNearby={retryNearby} onOpenAccount={onOpenAccount} />
        ) : !offline && userQuery.isError && (
          <View style={styles.notice}>
            <Pressable accessibilityRole="button" onPress={() => void userQuery.refetch()}>
              <Text style={styles.error}>Could not load your profile. Try again.</Text>
            </Pressable>
          </View>
        )}
      </AuthReveal>
      {user && <AuthReveal active reduced={reduced || !animateEntrance} delay={130} duration={800}>
        <ProfileRoles active={active} offline={offline} session={session} user={user} guardianQuery={guardianQuery} organizationQuery={organizationQuery}
          photo={photo.status === 'ready' ? { uri: photo.uri } : undefined} onOpenAccount={onOpenAccount}
          onOpenGuardian={guardian?.is_approved ? () => selectMode('guardian') : undefined}
          onOpenOrganization={() => selectMode('organization', defaultOrganization?.id)} />
      </AuthReveal>}
      <AuthReveal active reduced={reduced || !animateEntrance} delay={140} duration={800}>
        <GlassSurface variant="card" style={styles.sectionTitleSurface}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Preferences</Text>
        </GlassSurface>
      </AuthReveal>
      <AuthReveal active reduced={reduced || !animateEntrance} delay={210} duration={800}>
        <ProfilePreferences demo={demo} smsConfigured={!!getForwardingReceiver()} reduced={reduced} onSignOut={onSignOut} />
      </AuthReveal>
      </>}
    </ScrollView>
    </BlurTargetView>
    {active && user && (createOrganization || workspaceConfirmOpen || (rolePickerOpen && canSwitch)) && <GlassBackdrop variant="profileScrim" blurTarget={profileBlurTarget} />}
    {active && rolePickerOpen && canSwitch && user && <ProfileSwitcher mode={mode} reduced={reduced}
      name={user.name} photo={photo.status === 'ready' ? { uri: photo.uri } : undefined}
      guardian={guardian?.is_approved ? guardian : null} guardianArea={place} organizations={organizations} organizationId={organization?.id} organizationLogo={logo}
      invitations={invitations} offline={offline} onInvitationResponse={(invitation, decision) => {
        queryClient.setQueryData<MyOrganizationResult>([...organizationProfileKey, session, 'accounts'], previous =>
          previous ? { ...previous, invitations: previous.invitations?.filter(item => item.id !== invitation.id) } : previous);
        void queryClient.invalidateQueries({ queryKey: [...organizationProfileKey, session] });
        if (decision === 'accepted') selectMode('organization', invitation.organization_id);
      }}
      onCreate={(organizationQuery.data?.can_apply ?? !defaultOrganization) && !offline && organizationQuery.isSuccess ? () => {
        setRolePickerOpen(false);
        setCreateOrganization(true);
      } : undefined} onClose={() => setRolePickerOpen(false)} onSelect={selectMode} />}
    {active && createOrganization && user && <CreateOrganizationSheet key={session} session={session}
      offline={offline} reduced={reduced} onClose={() => setCreateOrganization(false)} onCreated={organizationId => {
        void queryClient.invalidateQueries({ queryKey: [...organizationProfileKey, session] });
        setCreateOrganization(false);
        selectMode('organization', organizationId);
      }} />}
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 14 },
  titleSurface: { alignSelf: 'flex-start', borderRadius: 22, paddingVertical: 8, paddingHorizontal: 18,
    marginLeft: 2, marginBottom: 14 },
  switcherTitle: { alignSelf: 'stretch', minHeight: 72, marginLeft: 0, paddingRight: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switcher: { minHeight: 46, minWidth: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 6, borderRadius: 23, backgroundColor: 'rgba(255,255,255,.65)', borderWidth: 1, borderColor: authColors.line },
  invitationDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: authColors.red },
  switcherPhoto: { width: 34, height: 34, borderRadius: 17 },
  title: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 28, lineHeight: 29, letterSpacing: -.98 },
  sectionTitleSurface: { alignSelf: 'flex-start', borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12,
    marginTop: 28, marginBottom: 10, marginLeft: 4 },
  sectionTitle: { fontFamily: authFonts.bold, color: authColors.muted, fontSize: 12, lineHeight: 15,
    letterSpacing: .72, textTransform: 'uppercase' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FDF1D8', borderRadius: 16,
    marginBottom: 10, paddingVertical: 10, paddingHorizontal: 12 },
  bannerText: { flex: 1, color: '#6B4700', fontFamily: authFonts.semibold, fontSize: 13 },
  retry: { color: '#6B4700', fontFamily: authFonts.bold, textDecorationLine: 'underline' },
  notice: { backgroundColor: 'rgba(255,255,255,.68)', padding: 16, borderRadius: 24 },
  error: { color: authColors.ink, fontFamily: authFonts.body, fontSize: 15 },
});
