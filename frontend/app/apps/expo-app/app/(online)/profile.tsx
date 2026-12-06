import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { Colors } from '../config/colors';
import Session from '../services/session';
import { UserService } from '../services/api/user.service';
import { GuardiansService } from '../services/api/guardians.service';
import { ApiClientError } from '../services/api/client';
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

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <MaterialIcons name={icon} size={wp('5%')} color={Colors.textPrimary} />
      <View style={styles.infoTextContainer}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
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
        <MaterialIcons name="person" size={wp('12%')} color={Colors.neutral[400]} />
      )}
    </View>
  );
}

function DocumentPhoto({ kind, label, userId }: { kind: PhotoKind; label: string; userId: number }) {
  const photo = useOwnPhoto(kind, userId);
  return (
    <View style={styles.docBlock}>
      <Text style={styles.infoLabel}>{label}</Text>
      {photo.status === 'ready' ? (
        <Image source={{ uri: photo.uri }} style={styles.docImage} resizeMode="contain" accessibilityLabel={label} />
      ) : (
        <Text style={styles.infoValue}>
          {photo.status === 'loading' ? 'Loading...' : photo.status === 'none' ? 'Not uploaded' : 'Could not be loaded'}
        </Text>
      )}
    </View>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const userQuery = useQuery({
    queryKey: USER_PROFILE_KEY,
    queryFn: () => UserService.getUserProfile(),
    retry: false,
  });

  // A 404 here only means the user is not a guardian, which is normal.
  const guardianQuery = useQuery({
    queryKey: GUARDIAN_PROFILE_KEY,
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

  const handleGoBack = () => {
    router.back();
  };

  const handleLogout = async () => {
    // No confirm dialog: Alert.alert does nothing on web.
    await Session.logout();
    router.replace('/(auth)/sign-up');
    // Do not show this account's data to the next person who signs in.
    queryClient.removeQueries({ queryKey: USER_PROFILE_KEY });
    queryClient.removeQueries({ queryKey: GUARDIAN_PROFILE_KEY });
  };

  if (userQuery.isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (userQuery.error || !userQuery.data) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={48} color={Colors.error} />
          <Text style={styles.errorText}>Failed to load profile</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              userQuery.refetch();
              guardianQuery.refetch();
            }}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} accessibilityRole="button">
            <MaterialIcons name="logout" size={wp('5%')} color={Colors.accentRed} />
            <Text style={styles.logoutText}>Log out</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const user = userQuery.data;
  const guardian = guardianQuery.data;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
          <MaterialIcons name="arrow-back" size={wp('6%')} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={styles.editButton}>
          <View style={{ width: wp('5%') }} />
        </View>
      </View>

      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          <ProfileAvatar userId={user.id} />
        </View>
        <Text style={styles.profileName}>{textOrNotProvided(user.name)}</Text>
        <Text style={styles.profilePhone}>{textOrNotProvided(user.phone_number)}</Text>
      </View>

      <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.tabContent}>
          <Text style={styles.sectionTitle}>Personal</Text>
          <View style={styles.infoCard}>
            <InfoRow icon="person" label="Full Name" value={textOrNotProvided(user.name)} />
            <InfoRow icon="phone" label="Phone Number" value={textOrNotProvided(user.phone_number)} />
            <InfoRow icon="email" label="Email Address" value={textOrNotProvided(user.email)} />
            <InfoRow icon="cake" label="Age" value={textOrNotProvided(user.age)} />
            <InfoRow icon="contact-phone" label="Emergency contact" value={textOrNotProvided([user.emergency_contact_name, user.emergency_contact_phone].filter(Boolean).join(', '))} />
            <InfoRow icon="bloodtype" label="Blood group" value={textOrNotProvided(user.blood_group)} />
          </View>

          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.infoCard}>
            <InfoRow icon="shield" label="Role" value={formatRole(user.role)} />
            <InfoRow icon="verified-user" label="Phone verified" value={user.is_verified ? 'Yes' : 'No'} />
            <InfoRow icon="calendar-today" label="Joined" value={formatMemberSince(user.created_at)} />
          </View>

          <Text style={styles.sectionTitle}>Documents</Text>
          <View style={styles.infoCard}>
            <DocumentPhoto kind="citizenship_front" label="Citizenship front" userId={user.id} />
            <DocumentPhoto kind="citizenship_back" label="Citizenship back" userId={user.id} />
          </View>

          {guardian ? (
            <>
              <Text style={styles.sectionTitle}>Guardian</Text>
              <View style={styles.infoCard}>
                <InfoRow icon="badge" label="Certificate" value={textOrNotProvided(guardian.certificate_type)} />
                <InfoRow icon="diversity-3" label="Status" value={guardianStatusLabel(guardian)} />
              </View>
              <View style={styles.statsContainer}>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{guardian.total_responses}</Text>
                  <Text style={styles.statLabel}>Responses</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statNumber}>{guardian.successful_responses}</Text>
                  <Text style={styles.statLabel}>Successful</Text>
                </View>
              </View>
            </>
          ) : guardianQuery.error ? (
            <View style={styles.infoCard}>
              <InfoRow icon="error-outline" label="Guardian" value="Guardian status could not be loaded" />
            </View>
          ) : null}
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} accessibilityRole="button">
          <MaterialIcons name="logout" size={wp('5%')} color={Colors.accentRed} />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: wp('3.6%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[500],
    marginBottom: hp('1%'),
    textTransform: 'uppercase',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('2%'),
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  backButton: {
    padding: wp('2%'),
  },
  headerTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  editButton: {
    padding: wp('2%'),
  },
  profileHeader: {
    alignItems: 'center',
    paddingVertical: hp('3%'),
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  avatarContainer: {
    marginBottom: hp('1.5%'),
  },
  avatar: {
    width: wp('20%'),
    height: wp('20%'),
    borderRadius: wp('10%'),
    backgroundColor: Colors.neutral[100],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.primary,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: wp('10%'),
  },
  docBlock: {
    paddingVertical: hp('1.5%'),
  },
  docImage: {
    width: '100%',
    height: hp('22%'),
    borderRadius: 8,
    backgroundColor: Colors.neutral[100],
  },
  profileName: {
    fontSize: wp('5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.5%'),
  },
  profilePhone: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceLight,
    paddingHorizontal: wp('4%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: hp('1.5%'),
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[400],
    marginTop: hp('0.3%'),
  },
  activeTabText: {
    fontFamily: 'PublicSans_700Bold',
    color: Colors.primary,
  },
  scrollContainer: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  tabContent: {
    padding: wp('4%'),
  },
  infoCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: wp('4%'),
    marginBottom: hp('2%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: hp('1.5%'),
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[100],
  },
  infoTextContainer: {
    flex: 1,
    marginLeft: wp('3%'),
  },
  infoLabel: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginBottom: hp('0.3%'),
  },
  infoValue: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: hp('2%'),
  },
  statCard: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    padding: wp('4%'),
    alignItems: 'center',
    flex: 0.48,
    borderWidth: 1,
    borderColor: Colors.neutral[200],
  },
  statIcon: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: hp('1%'),
  },
  statNumber: {
    fontSize: wp('6%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  statLabel: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    textAlign: 'center',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: wp('2%'),
    marginHorizontal: wp('4%'),
    marginVertical: hp('3%'),
    paddingVertical: hp('1.6%'),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentRed,
    backgroundColor: Colors.surfaceLight,
  },
  logoutText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.accentRed,
  },
  editInput: {
    fontSize: wp('3.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.textPrimary,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('1%'),
    backgroundColor: Colors.backgroundLight,
    marginTop: hp('0.5%'),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
  },
  loadingText: {
    marginTop: hp('2%'),
    fontSize: wp('4%'),
    color: Colors.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.backgroundLight,
    paddingHorizontal: wp('8%'),
  },
  errorText: {
    marginTop: hp('2%'),
    fontSize: wp('4%'),
    color: Colors.error,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: hp('3%'),
    backgroundColor: Colors.primary,
    paddingHorizontal: wp('6%'),
    paddingVertical: hp('1.5%'),
    borderRadius: wp('3%'),
  },
  retryButtonText: {
    color: Colors.white,
    fontSize: wp('4%'),
    fontWeight: '600',
  },
});