import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRound } from 'lucide-react-native';
import { AppBar, Button, Card, Row, StatusChip } from '../../components/ui';
import { colors, radius, spacing, typography } from '../config/theme';
import Session from '../services/session';
import { UserService } from '../services/api/user.service';
import { GuardiansService } from '../services/api/guardians.service';
import { OrganizationsService } from '../services/api/organization.service';
import { VolunteersService } from '../services/api/volunteer.service';
import ApiClient, { ApiClientError } from '../services/api/client';
import {
  textOrNotProvided,
  formatMemberSince,
  formatRole,
  guardianStatusLabel,
} from '../services/profile-display';
import { fetchOwnPhoto } from '../services/profile-photo';
import type { PhotoKind } from '../services/profile-photo';

const USER_PROFILE_KEY = ['profile', 'user'] as const;
const GUARDIAN_PROFILE_KEY = ['profile', 'guardian'] as const;
const ORGANIZATION_PROFILE_KEY = ['profile', 'organization'] as const;
const VOLUNTEER_PROFILE_KEY = ['profile', 'volunteer'] as const;

function AccountDetail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.caption}>{label}</Text>
      <Text selectable style={styles.body}>{value}</Text>
    </View>
  );
}

type PhotoState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ready'; uri: string };

// Loads one of the signed-in user's own photos and frees it again when the screen goes away.
function useOwnPhoto(kind: PhotoKind, userId: number): PhotoState {
  const [state, setState] = useState<PhotoState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    const held: { release: (() => void) | null } = { release: null };
    setState({ status: 'loading' });
    fetchOwnPhoto(kind, userId)
      .then((photo) => {
        if (!photo) {
          if (!cancelled) setState({ status: 'none' });
          return;
        }
        if (cancelled) {
          photo.release();
          return;
        }
        held.release = photo.release;
        setState({ status: 'ready', uri: photo.uri });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
      if (held.release) held.release();
    };
  }, [kind, userId]);
  return state;
}

function ProfileAvatar({ userId }: { userId: number }) {
  const photo = useOwnPhoto('photo', userId);
  return (
    <View style={styles.avatar}>
      {photo.status === 'ready' ? (
        <Image source={{ uri: photo.uri }} style={styles.avatarImage} accessibilityLabel="Your profile photo" />
      ) : (
        <UserRound size={32} color={colors.text2} />
      )}
    </View>
  );
}

function DocumentPhoto({ kind, label, userId }: { kind: PhotoKind; label: string; userId: number }) {
  const photo = useOwnPhoto(kind, userId);
  return (
    <View style={styles.docBlock}>
      <Text style={styles.caption}>{label}</Text>
      {photo.status === 'ready' ? (
        <Image source={{ uri: photo.uri }} style={styles.docImage} resizeMode="contain" accessibilityLabel={label} />
      ) : (
        <Text style={styles.body}>
          {photo.status === 'loading' ? 'Loading...' : photo.status === 'none' ? 'Not uploaded' : 'Could not be loaded'}
        </Text>
      )}
    </View>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSyncExternalStore(
    ApiClient.subscribeSession, ApiClient.getSessionVersion, ApiClient.getSessionVersion,
  );

  useFocusEffect(useCallback(() => {
    for (const key of [GUARDIAN_PROFILE_KEY, VOLUNTEER_PROFILE_KEY, ORGANIZATION_PROFILE_KEY]) {
      void queryClient.invalidateQueries({ queryKey: [...key, session], exact: true });
    }
  }, [queryClient, session]));

  const userQuery = useQuery({
    queryKey: [...USER_PROFILE_KEY, session],
    queryFn: () => UserService.getUserProfile(),
    retry: false,
  });

  // A 404 here only means the user is not a guardian, which is normal.
  const guardianQuery = useQuery({
    queryKey: [...GUARDIAN_PROFILE_KEY, session],
    queryFn: async () => {
      try {
        return await GuardiansService.getMyProfile();
      } catch (e) {
        if (e instanceof ApiClientError && e.statusCode === 404) return null;
        throw e;
      }
    },
    retry: false,
  });

  const [showDocuments, setShowDocuments] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const logoutInFlight = React.useRef(false);

  const organizationQuery = useQuery({
    queryKey: [...ORGANIZATION_PROFILE_KEY, session],
    queryFn: () => OrganizationsService.getMine(),
    enabled: !!userQuery.data,
    retry: false,
  });
  const volunteerQuery = useQuery({
    queryKey: [...VOLUNTEER_PROFILE_KEY, session],
    queryFn: () => VolunteersService.getMine(),
    enabled: !!userQuery.data,
    retry: false,
  });

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(online)/home');
  };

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
  const guardian = guardianQuery.data;
  const organization = organizationQuery.data?.organization;
  const volunteer = volunteerQuery.data?.volunteer;
  const rolesFailed = guardianQuery.isError || organizationQuery.isError || volunteerQuery.isError;
  const rolesLoading = guardianQuery.isFetching || organizationQuery.isFetching || volunteerQuery.isFetching;

  const signOutControls = confirmLogout ? (
    <View style={styles.stack}>
      <Text style={styles.body}>You’ll need to sign in again to use this account.</Text>
      {!!logoutError && <Text accessibilityRole="alert" style={styles.body}>{logoutError}</Text>}
      <Button label={signingOut ? 'Signing out...' : 'Confirm sign out'} variant="danger" onPress={logout} disabled={signingOut} fullWidth />
      <Button label="Stay signed in" variant="ghost" onPress={() => setConfirmLogout(false)} disabled={signingOut} fullWidth />
    </View>
  ) : (
    <Button label="Sign out" variant="ghost" onPress={() => setConfirmLogout(true)} fullWidth />
  );

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <AppBar title="Profile" onBack={signingOut ? undefined : goBack} />
      {userQuery.isLoading ? (
        <ActivityIndicator color={colors.text} size="large" style={styles.loader} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {!user ? (
            <View style={styles.stack}>
              <Text accessibilityRole="alert" style={styles.body}>Could not load your profile.</Text>
              <Button label="Try again" onPress={() => userQuery.refetch()} fullWidth />
            </View>
          ) : (
            <>
              <View style={styles.identity}>
                <ProfileAvatar userId={user.id} />
                <View style={styles.identityCopy}>
                  <Text accessibilityRole="header" style={styles.title}>{textOrNotProvided(user.name)}</Text>
                  <Text style={styles.body}>{textOrNotProvided(user.phone_number)}</Text>
                  <StatusChip label={formatRole(user.role)} tone="neutral" />
                </View>
              </View>

              <View style={styles.stack}>
                  <Text accessibilityRole="header" style={styles.title}>Roles and applications</Text>
                  <Card flush>
                    <Row
                      title="Guardian"
                      subtitle="Respond to emergency alerts in your community."
                      divider
                    />
                    {guardian ? (
                      <Row
                        title={guardian.is_approved ? 'Open Guardian alerts' : 'Guardian application status'}
                        subtitle={guardianStatusLabel(guardian)}
                        onPress={guardian.is_approved
                          ? () => router.push('/(online)/guardian-incidents')
                          : undefined}
                      />
                    ) : guardianQuery.isSuccess && !guardianQuery.isFetching ? (
                      <Row title="Apply to be a guardian"
                        onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/guardian', params: { from: 'profile' } })} />
                    ) : null}
                  </Card>
                  <Card flush>
                    <Row
                      title="Volunteer"
                      subtitle="Provide medical or logistics support."
                      divider
                    />
                    {volunteer ? (
                      <Row title="View volunteer application"
                        subtitle={volunteer.stage.replace(/_/g, ' ')}
                        onPress={() => router.push('/(online)/volunteer-status')} />
                    ) : volunteerQuery.isSuccess && !volunteerQuery.isFetching ? (
                      <Row title="Apply to volunteer"
                        onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/volunteer-kyc', params: { from: 'profile' } })} />
                    ) : null}
                  </Card>
                  <Card flush>
                    <Row
                      title="Organization"
                      subtitle="Apply on behalf of an NGO or emergency service provider."
                      divider
                    />
                    {organization ? (
                      <Row title="View organization status" subtitle={organization.name}
                        onPress={() => router.push('/(online)/organization-status')} />
                    ) : organizationQuery.isSuccess && !organizationQuery.isFetching ? (
                      <Row title="Apply as an organization"
                        onPress={() => router.push({ pathname: '/(auth)/(profile-forms)/organization', params: { from: 'profile' } })} />
                    ) : null}
                  </Card>
                  {guardian && (
                    <Text style={styles.body}>
                      {textOrNotProvided(guardian.certificate_type)} · {guardian.total_responses} responses · {guardian.successful_responses} successful
                    </Text>
                  )}
                  {rolesLoading && <Text style={styles.caption}>Checking roles and applications...</Text>}
                  {rolesFailed && (
                    <Button
                      label="Retry roles and applications"
                      variant="secondary"
                      onPress={() => {
                        if (guardianQuery.isError) void guardianQuery.refetch();
                        if (organizationQuery.isError) void organizationQuery.refetch();
                        if (volunteerQuery.isError) void volunteerQuery.refetch();
                      }}
                      fullWidth
                    />
                  )}
              </View>

              <Card>
                <View style={styles.stack}>
                  <Text accessibilityRole="header" style={styles.title}>Personal details</Text>
                  <AccountDetail label="Email" value={textOrNotProvided(user.email)} />
                  <AccountDetail label="Age" value={textOrNotProvided(user.age)} />
                  <AccountDetail label="Blood group" value={textOrNotProvided(user.blood_group)} />
                  <AccountDetail label="Emergency contact" value={textOrNotProvided([user.emergency_contact_name, user.emergency_contact_phone].filter(Boolean).join(', '))} />
                </View>
              </Card>
              <Card>
                <View style={styles.stack}>
                  <Text accessibilityRole="header" style={styles.title}>Account</Text>
                  <AccountDetail label="Phone verified" value={user.is_verified ? 'Yes' : 'No'} />
                  <AccountDetail label="Joined" value={formatMemberSince(user.created_at)} />
                  <Button
                    label={showDocuments ? 'Hide documents' : 'View documents'}
                    variant="secondary"
                    onPress={() => setShowDocuments(!showDocuments)}
                    fullWidth
                  />
                  {showDocuments && (
                    <>
                      <DocumentPhoto kind="citizenship_front" label="Citizenship front" userId={user.id} />
                      <DocumentPhoto kind="citizenship_back" label="Citizenship back" userId={user.id} />
                    </>
                  )}
                </View>
              </Card>
            </>
          )}
          {signOutControls}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loader: { margin: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.lg },
  stack: { gap: spacing.sm },
  detail: { gap: spacing.xxs },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityCopy: { flex: 1, alignItems: 'flex-start', gap: spacing.xs },
  title: { ...typography.title, color: colors.text },
  body: { ...typography.body, color: colors.text },
  caption: { ...typography.caption, color: colors.text2 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  avatarImage: { width: '100%', height: '100%' },
  docBlock: { gap: spacing.xs },
  docImage: { width: '100%', height: 180, borderRadius: radius.md, backgroundColor: colors.surface2 },
});
