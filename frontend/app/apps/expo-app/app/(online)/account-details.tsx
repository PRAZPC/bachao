import React, { useCallback, useState, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { HomeTabPane } from '../../components/home/HomeTabPane';
import { DrawerTabs, type DrawerTabItem } from '../../components/ui/DrawerTabs';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../../components/SheetMotion';
import { AccountRoleCard } from '../../components/profile/AccountRoleCard';
import { RoleStatusAction } from '../../components/profile/RoleStatusSheet';
import { authColors, authFonts } from '../config/authTheme';
import { radius, spacing } from '../config/theme';
import Session from '../services/session';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';
import { UserService } from '../services/api/user.service';
import { GuardiansService } from '../services/api/guardians.service';
import { OrganizationsService } from '../services/api/organization.service';
import { VolunteersService } from '../services/api/volunteer.service';
import ApiClient from '../services/api/client';
import {
  textOrNotProvided,
  formatMemberSince,
  formatRole,
  guardianStatusLabel,
} from '../services/profile-display';
import { useOwnPhoto } from '../../components/profile/useOwnPhoto';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { ProtectedDocuments } from '../../components/profile/ProtectedDocuments';
import { guardianProfileKey, organizationProfileKey, volunteerProfileKey } from '../../components/profile/useRoleApplicationStatus';

const USER_PROFILE_KEY = ['profile', 'user'] as const;

type AccountSection = 'account' | 'details' | 'documents' | 'roles';
type AccountPage = Exclude<AccountSection, 'account'>;

const accountPages: Record<AccountPage, DrawerTabItem<AccountSection> & { title: string }> = {
  details: { key: 'details', label: 'Details', closeLabel: 'Close Personal details', title: 'Personal details' },
  documents: { key: 'documents', label: 'Documents', closeLabel: 'Close Protected documents', title: 'Protected documents' },
  roles: { key: 'roles', label: 'Applications', closeLabel: 'Close Role applications', title: 'Role applications' },
};

function AccountDetail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.caption}>{label}</Text>
      <Text selectable style={styles.body}>{value}</Text>
    </View>
  );
}


function AccountLink({ title, description, onPress }: { title: string; description: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.accountLink}>
      <View style={styles.identityCopy}>
        <Text style={styles.accountLinkLabel}>{title}</Text>
        <Text style={styles.caption}>{description}</Text>
      </View>
      <ChevronRight size={16} color={authColors.ink} />
    </Pressable>
  );
}

export default function AccountProfile() {
  const { action } = useLocalSearchParams<{ action?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { height } = useWindowDimensions();
  const queryClient = useQueryClient();
  const { canReachInternet } = useNetworkStatus();
  const session = useSyncExternalStore(
    ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion,
  );

  const focused = useIsFocused();

  const [section, setSection] = useState<AccountSection>(action === 'applications' ? 'roles' : 'account');
  const [openPages, setOpenPages] = useState<AccountPage[]>(action === 'applications' ? ['roles'] : []);
  const tabsOpen = openPages.length > 0;

  React.useEffect(() => {
    if (action !== 'applications') return;
    setSection('roles');
    setOpenPages(current => current.includes('roles') ? current : [...current, 'roles']);
  }, [action]);

  function openPage(page: AccountPage) {
    setOpenPages(current => current.includes(page) ? current : [...current, page]);
    setSection(page);
  }

  const closePage = useCallback((page: AccountSection) => {
    setOpenPages(current => current.filter(item => item !== page));
    setSection(current => current === page ? 'account' : current);
  }, []);

  const userQuery = useQuery({
    queryKey: [...USER_PROFILE_KEY, session],
    queryFn: () => UserService.getUserProfile(),
    retry: false,
    enabled: canReachInternet && action !== 'sign-out',
  });

  const canLoadRoles = focused && section === 'roles' && canReachInternet &&
    !!userQuery.data && userQuery.data.is_verified !== false && action !== 'sign-out';

  // A 404 here only means the user is not a guardian, which is normal.
  const guardianQuery = useQuery({
    queryKey: [...guardianProfileKey, session],
    queryFn: GuardiansService.findMyProfile,
    retry: false,
    enabled: canLoadRoles,
    staleTime: 15_000,
  });

  const [photoAttempt, setPhotoAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const logoutInFlight = React.useRef(false);

  const organizationQuery = useQuery({
    queryKey: [...organizationProfileKey, session],
    queryFn: () => OrganizationsService.getMine(),
    enabled: canLoadRoles,
    staleTime: 15_000,
    retry: false,
  });
  const volunteerQuery = useQuery({
    queryKey: [...volunteerProfileKey, session],
    queryFn: () => VolunteersService.getMine(),
    enabled: canLoadRoles,
    staleTime: 15_000,
    retry: false,
  });

  const goBack = useCallback(() => {
    // After a role form, browser history can lead out of the signed-in stack.
    // Only pop this sheet when there's a signed-in screen beneath it.
    if ((navigation.getState()?.index ?? 0) > 0) router.back();
    else router.replace({ pathname: '/(online)/home', params: { tab: 'profile' } });
  }, [navigation, router]);

  const logout = async () => {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    setSigningOut(true);
    setLogoutError('');
    try {
      await Session.logout();
      router.replace('/(auth)/sign-up');
      queryClient.removeQueries({ queryKey: ['profile'] });
    } catch {
      setLogoutError('Could not sign out. Try again.');
    } finally {
      logoutInFlight.current = false;
      setSigningOut(false);
    }
  };

  const user = userQuery.data;
  const avatar = useOwnPhoto('photo', action === 'sign-out' ? undefined : user?.id, photoAttempt);
  const guardianStatusAction = {
    label: 'View guardian application',
    onPress: () => router.push({ pathname: '/(online)/guardian-status', params: { from: 'account' } }),
  } as const;
  const guardian = guardianQuery.data;
  const organization = organizationQuery.data?.organization;
  const volunteer = volunteerQuery.data?.volunteer;
  const rolesFailed = guardianQuery.isError || organizationQuery.isError || volunteerQuery.isError;
  const rolesLoading = guardianQuery.isFetching || organizationQuery.isFetching || volunteerQuery.isFetching;
  const guardianDraft = RoleApplicationDraft.has('guardian');
  const volunteerDraft = RoleApplicationDraft.has('volunteer-kyc');
  const organizationDraft = RoleApplicationDraft.has('organization');

  const reduced = useReducedMotion();
  const closeSection = useCallback(() => {
    if (logoutInFlight.current) return;
    if (section === 'account') goBack();
    else closePage(section);
  }, [closePage, goBack, section]);
  const { gesture, slide, dismiss, closing } = useSheetDismiss(
    closeSection, reduced, !signingOut, section === 'account',
  );

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss]));

  if (action === 'sign-out') {
    return (
      <SafeAreaView style={styles.signOutScrim}>
        <Pressable accessible={false} disabled={signingOut} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View style={[styles.signOutSheet, slide]} entering={reduced ? undefined : sheetEnter}
          pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          {signingOut ? <View style={styles.busyGripSpace} /> :
            <DismissGrip gesture={gesture} label="Dismiss sign-out" onPress={dismiss} />}
          <Text accessibilityRole="header" style={styles.signOutTitle}>Sign out?</Text>
          <Text style={styles.signOutBody}>Signing out clears unsubmitted role applications. A report in progress stays active.</Text>
          {!!logoutError && <Text accessibilityRole="alert" style={styles.signOutError}>{logoutError}</Text>}
          <Pressable accessibilityRole="button" accessibilityState={{ busy: signingOut, disabled: signingOut }}
            disabled={signingOut} onPress={() => { void logout(); }} style={styles.signOutPrimary}>
            <Text style={styles.signOutPrimaryText}>{signingOut ? 'Signing out…' : 'Sign out'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={signingOut} onPress={dismiss} style={styles.signOutSecondary}>
            <Text style={styles.signOutSecondaryText}>Stay signed in</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
    );
  }

  const tabs: DrawerTabItem<AccountSection>[] = [
    { key: 'account', label: 'Account' }, ...openPages.map(page => accountPages[page]),
  ];
  const panelHeight = Math.min(570, Math.max(0, height * 0.86));
  return (
    <SafeAreaView style={styles.signOutScrim}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
      <Animated.View style={[styles.accountSheet, tabsOpen && { height: panelHeight }, slide]}
        entering={reduced ? undefined : sheetEnter}
        pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
        {tabsOpen ? (
          <GestureDetector gesture={gesture} touchAction="pan-x">
            <View style={styles.tabStrip}>
              <DrawerTabs items={tabs} selected={section} onSelect={setSection} onClose={closePage}
                scrollable={tabs.length > 2} />
            </View>
          </GestureDetector>
        ) : <DismissGrip gesture={gesture} label="Close Account" onPress={dismiss} />}
        <View style={tabsOpen ? styles.panes : styles.accountScroll}>
          <HomeTabPane name="account-overview" active={section === 'account'} reduced={reduced || !tabsOpen}
            inline={!tabsOpen}>
            <ScrollView style={styles.accountScroll} contentContainerStyle={styles.accountBody} showsVerticalScrollIndicator={false}>
              <View style={styles.accountContent}>
                {!user ? (
                  <View style={styles.stack}>
                    {userQuery.isLoading ? <ActivityIndicator accessibilityLabel="Loading profile" color={authColors.red} /> :
                      <Text accessibilityLiveRegion="polite" style={styles.body}>
                        {canReachInternet ? 'Could not load your profile.' : 'You’re offline. Reconnect to see your account.'}
                      </Text>}
                    {canReachInternet && userQuery.isError && <AccountLink title="Retry" description="Refresh account details" onPress={() => void userQuery.refetch()} />}
                  </View>
                ) : (
                  <>
                    <View style={styles.identity}>
                      <View style={styles.avatar}>
                        {avatar.status === 'ready' ? <Image source={{ uri: avatar.uri }} onError={avatar.onError} style={styles.avatarImage} accessibilityLabel="Your profile photo" /> :
                          <Text style={styles.initials}>{(user.name ?? '').trim().slice(0, 1).toUpperCase() || 'B'}</Text>}
                      </View>
                      <View style={styles.identityCopy}>
                        <Text accessibilityRole="header" style={styles.signOutTitle}>{textOrNotProvided(user.name)}</Text>
                        <Text style={[styles.verification, user.is_verified === false && styles.verificationPending]}>
                          {user.is_verified === false ? 'Not verified' : user.role === 'user' ? 'Verified citizen' : formatRole(user.role)}
                        </Text>
                      </View>
                      <Pressable accessibilityRole="button" onPress={dismiss} style={styles.accountBack}>
                        <Text style={styles.accountLinkLabel}>Done</Text>
                      </Pressable>
                    </View>
                    {!canReachInternet && <Text style={styles.accountNotice}>You’re offline. Showing saved details.</Text>}
                    {avatar.status === 'error' && canReachInternet && <AccountLink title="Couldn’t load your photo" description="Retry"
                      onPress={() => setPhotoAttempt(value => value + 1)} />}
                    {user.is_verified === false && <Text style={styles.accountNotice}>Verify your identity to apply for roles.</Text>}
                    <AccountLink title="Personal details" description="Name, phone and email" onPress={() => openPage('details')} />
                    <AccountLink title="Protected documents" description="Identity photos" onPress={() => openPage('documents')} />
                    <AccountLink title="Role applications" description="Guardian, Volunteer and Organization" onPress={() => openPage('roles')} />
                  </>
                )}
              </View>
            </ScrollView>
          </HomeTabPane>
          {user && openPages.includes('details') && (
            <AccountPane page="details" active={section === 'details'} reduced={reduced}>
              <>
                <View style={styles.detailGroup}>
                  <AccountDetail label="Name" value={textOrNotProvided(user.name)} />
                  <AccountDetail label="Age" value={textOrNotProvided(user.age)} />
                </View>
                <View style={styles.detailGroup}>
                  <AccountDetail label="Phone" value={textOrNotProvided(user.phone_number)} />
                  <AccountDetail label="Email" value={textOrNotProvided(user.email)} />
                </View>
                <AccountDetail label="Joined" value={formatMemberSince(user.created_at)} />
              </>
            </AccountPane>
          )}
          {user && section === 'documents' && (
            <AccountPane page="documents" active reduced={reduced}>
              {user.is_verified === false || !canReachInternet ? (
                <Text style={styles.accountNotice}>{canReachInternet ? 'Documents are hidden until your identity is verified.' : 'Reconnect to view your documents.'}</Text>
              ) : <ProtectedDocuments key={`${session}:${user.id}`} userId={user.id} />}
            </AccountPane>
          )}
          {user && openPages.includes('roles') && (
            <AccountPane page="roles" active={section === 'roles'} reduced={reduced}>
              {user.is_verified === false ? (
                  <Text style={styles.accountNotice}>Verify your identity to apply for roles.</Text>
                ) : !canReachInternet ? (
                  <Text style={styles.accountNotice}>Reconnect to check your applications.</Text>
                ) : (
                  <View style={styles.stack}>
                    <AccountRoleCard role="guardian"
                      status={guardian ? { label: guardian.document_request?.pending ? 'Action needed' : guardianStatusLabel(guardian), tone: guardian.is_approved ? 'ok' : 'warn' }
                        : guardianDraft ? { label: 'Draft saved' } : undefined}
                      details={guardian
                        ? `${textOrNotProvided(guardian.certificate_type)} · ${guardian.total_responses} responses · ${guardian.successful_responses} successful`
                        : undefined}
                      action={guardian
                        ? guardian.is_approved ? { label: 'Open Guardian alerts', onPress: () => router.push('/(online)/guardian-incidents') } : guardianStatusAction
                        : guardianQuery.isSuccess && !guardianQuery.isFetching ? {
                          label: guardianDraft ? 'Continue guardian application' : 'Apply to be a guardian',
                          onPress: () => router.push({ pathname: '/(auth)/(profile-forms)/guardian', params: { from: 'profile' } }),
                        } : undefined}
                      secondaryAction={guardian?.is_approved ? guardianStatusAction : undefined} />
                    <AccountRoleCard role="volunteer"
                      status={volunteer ? { label: volunteer.document_request?.pending ? 'Action needed' : volunteer.stage.replace(/_/g, ' ') }
                        : volunteerDraft ? { label: 'Draft saved' } : undefined}
                      action={volunteer ? { label: 'View volunteer application', onPress: () => router.push({ pathname: '/(online)/volunteer-status', params: { from: 'account' } }) }
                        : volunteerQuery.isSuccess && !volunteerQuery.isFetching ? {
                          label: volunteerDraft ? 'Continue volunteer application' : 'Apply to volunteer',
                          onPress: () => router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc', params: { from: 'profile' } }),
                        } : undefined} />
                    <AccountRoleCard role="organization"
                      status={organization?.document_request?.pending ? { label: 'Action needed', tone: 'warn' }
                        : organizationDraft && !organization ? { label: 'Draft saved' } : undefined}
                      details={organization?.name}
                      action={organization ? { label: 'View organization status', onPress: () => router.push({ pathname: '/(online)/organization-status', params: { from: 'account' } }) }
                        : organizationQuery.isSuccess && !organizationQuery.isFetching ? {
                          label: organizationDraft ? 'Continue organization application' : 'Apply as an organization',
                          onPress: () => router.push({ pathname: '/(auth)/(profile-forms)/organization', params: { from: 'profile' } }),
                        } : undefined} />
                    {rolesLoading && <Text accessibilityLiveRegion="polite" style={styles.caption}>Checking roles and applications…</Text>}
                    {rolesFailed && (
                      <RoleStatusAction label="Retry roles and applications" variant="secondary" onPress={() => {
                        if (guardianQuery.isError) void guardianQuery.refetch();
                        if (organizationQuery.isError) void organizationQuery.refetch();
                        if (volunteerQuery.isError) void volunteerQuery.refetch();
                      }} />
                    )}
                  </View>)}
            </AccountPane>
          )}
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

function AccountPane({ page, active, reduced, children }: {
  page: AccountPage; active: boolean; reduced: boolean; children: React.ReactNode;
}) {
  return (
    <HomeTabPane name={'account-' + page} active={active} reduced={reduced}>
      <ScrollView contentContainerStyle={[styles.accountBody, styles.accountContent]} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.signOutTitle}>{accountPages[page].title}</Text>
        {children}
      </ScrollView>
    </HomeTabPane>
  );
}

const styles = StyleSheet.create({
  signOutScrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#00000059', padding: 10 },
  signOutSheet: { width: '100%', maxWidth: 520, borderRadius: 32, padding: 22, paddingTop: 6, backgroundColor: '#FFFFFF', gap: 8 },
  busyGripSpace: { height: 26 },
  signOutTitle: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  signOutBody: { fontFamily: authFonts.body, fontSize: 14, color: authColors.muted, marginBottom: 5 },
  signOutError: { fontFamily: authFonts.semibold, color: authColors.error, fontSize: 13 },
  signOutPrimary: { minHeight: 56, borderRadius: 28, backgroundColor: authColors.ink, alignItems: 'center', justifyContent: 'center' },
  signOutPrimaryText: { fontFamily: authFonts.bold, fontSize: 14, color: '#FFFFFF' },
  signOutSecondary: { minHeight: 56, borderRadius: 28, backgroundColor: '#1111130F', alignItems: 'center', justifyContent: 'center' },
  signOutSecondaryText: { fontFamily: authFonts.bold, fontSize: 14, color: authColors.ink },
  stack: { gap: spacing.sm },
  accountSheet: { flexGrow: 0, width: '100%', maxWidth: 520, maxHeight: '92%', backgroundColor: '#FFFFFF', borderRadius: 32 },
  accountScroll: { flexGrow: 0, flexShrink: 1 },
  accountBody: { padding: 22, paddingTop: 6 },
  accountContent: { gap: 10 },
  tabStrip: { paddingHorizontal: 16, flexShrink: 0 },
  panes: { flex: 1, minHeight: 0 },
  accountLink: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1,
    borderColor: authColors.line, borderRadius: 22 },
  accountLinkLabel: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14 },
  accountBack: { minWidth: 48, minHeight: 48, borderRadius: 24, backgroundColor: authColors.soft, justifyContent: 'center',
    alignItems: 'center', paddingHorizontal: 10 },
  initials: { fontFamily: authFonts.heading, color: authColors.ink, fontSize: 26 },
  verification: { alignSelf: 'flex-start', backgroundColor: '#E4F5F1', color: '#0A6B5E', paddingVertical: 4, paddingHorizontal: 9,
    borderRadius: 18, overflow: 'hidden', fontFamily: authFonts.bold, fontSize: 11 },
  verificationPending: { backgroundColor: '#FDF1D8', color: '#8A5A00' },
  accountNotice: { backgroundColor: '#FDF1D8', color: '#6B4700', padding: 11, borderRadius: 15,
    overflow: 'hidden', fontFamily: authFonts.semibold, fontSize: 13 },
  detailGroup: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: authColors.line },
  detail: { flex: 1, gap: spacing.xxs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityCopy: { flex: 1, alignItems: 'flex-start', gap: spacing.xs },
  body: { fontFamily: authFonts.body, fontSize: 14, lineHeight: 20, color: authColors.ink },
  caption: { fontFamily: authFonts.body, fontSize: 13, lineHeight: 18, color: authColors.muted },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.soft,
  },
  avatarImage: { width: '100%', height: '100%' },
});
