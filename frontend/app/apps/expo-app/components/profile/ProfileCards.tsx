import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';

const empty = '—';

type ProfileCardsProps = {
  name: string; location: string; verified: boolean; avatar?: ImageSourcePropType;
  reports?: number; guardiansMet?: number; safeDays?: number | null;
  blood?: string | null; allergies?: string; conditions?: string; medicalShared?: boolean;
  contactCount: number; contactPhotos?: ImageSourcePropType[];
  nearby?: { count: number; radius_km: number };
  nearbyMessage?: string;
  onRetryNearby?: () => void;
  onOpenAccount?: () => void;
  onMedicalId?: () => void;
  onContacts?: () => void;
};

export function ProfileCards({
  name, location, verified, avatar, reports, guardiansMet, safeDays,
  blood, allergies, conditions, medicalShared, contactCount, contactPhotos, nearby, nearbyMessage, onRetryNearby, onOpenAccount, onMedicalId, onContacts,
}: ProfileCardsProps) {
  return <View style={styles.cards}>
    <View style={[styles.card, styles.coverCard]}>
      <Pressable disabled={!onOpenAccount} accessibilityRole={onOpenAccount ? 'button' : undefined}
        accessibilityLabel={onOpenAccount ? 'Open account details for ' + name : undefined} onPress={onOpenAccount}>
        <View style={styles.cover}>
          <Text style={[styles.verified, !verified && styles.unverified]}>{verified ? 'Verified citizen' : 'Unverified'}</Text>
        </View>
        <View style={styles.avatar}>
          {avatar ? <Image source={avatar} fadeDuration={0} style={styles.portrait} resizeMode="cover" />
            : <HomeIcon name="profile" size={32} color={authColors.muted} />}
        </View>
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name}>{name}</Text>
          <Text style={styles.muted}>{location}</Text>
        </View>
      </Pressable>
      <View style={styles.stats}>
        <ProfileStat value={reports} label="Reports" accessibilityLabel="Reports this year" />
        <ProfileStat value={guardiansMet} label="Guardians met" />
        <ProfileStat value={safeDays} label="Safe days" />
      </View>
    </View>
    <Pressable style={styles.card} accessibilityRole={onMedicalId ? "button" : undefined} onPress={onMedicalId}>
      <View style={styles.medicalHeader}>
        <Text style={styles.cardTitle}>Medical ID</Text>
        {medicalShared && <Text style={styles.medicalPill}>Shown to guardians</Text>}
      </View>
      <View style={styles.medicalFields}>
        <MedicalField label="Blood" value={blood} emphasis />
        <MedicalField label="Allergies" value={allergies} />
        <MedicalField label="Conditions" value={conditions} />
      </View>
    </Pressable>
    <View style={styles.pair}>
      <Pressable style={[styles.card, styles.contactCard]} accessibilityRole={onContacts ? "button" : undefined} onPress={onContacts}>
        <Text style={styles.cardTitle}>Contacts</Text>
        <View style={styles.contactPhotos}>
          {contactPhotos?.length ? contactPhotos.map((photo, index) => (
            <Image key={index} source={photo} resizeMode="cover" fadeDuration={0} style={styles.contactPhoto} />
          )) : contactCount > 0 && <View style={styles.contactPhoto}><HomeIcon name="profile" size={17} color={authColors.muted} /></View>}
        </View>
        <Text style={styles.muted}>{contactCount} added</Text>
      </Pressable>
      <View style={[styles.card, styles.nearbyCard]}>
        <Text style={styles.cardTitle}>Nearby</Text>
        <Text style={styles.guardianCount}>{nearby?.count ?? empty}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {nearby ? `guardians in ${nearby.radius_km} km` : nearbyMessage ?? 'Location unavailable'}
        </Text>
        {onRetryNearby && <Pressable accessibilityRole="button" accessibilityLabel="Retry nearby guardian count"
          onPress={onRetryNearby} style={styles.retryNearby}>
          <Text style={styles.retryNearbyLabel}>Retry</Text>
        </Pressable>}
      </View>
    </View>
  </View>;
}

function ProfileStat({ value, label, accessibilityLabel = label }: {
  value?: number | null; label: string; accessibilityLabel?: string;
}) {
  return <View accessible accessibilityLabel={accessibilityLabel + ', ' + (value ?? 'unavailable')} style={styles.stat}>
    <Text style={styles.statValue}>{value ?? empty}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>;
}

function MedicalField({ label, value, emphasis = false }: {
  label: string; value?: string | null; emphasis?: boolean;
}) {
  return <View style={styles.medicalField}>
    <Text style={styles.muted}>{label}</Text>
    <Text style={emphasis ? styles.blood : styles.medicalValue}>{value || empty}</Text>
  </View>;
}

const styles = StyleSheet.create({
  cards: { gap: 10 },
  card: { backgroundColor: 'rgba(255,255,255,.68)', borderColor: 'rgba(255,255,255,.75)',
    borderWidth: 1, borderRadius: 24, padding: 16 },
  coverCard: { overflow: 'hidden', padding: 0 },
  cover: { height: 86, backgroundColor: '#ECEBFA', padding: 12, alignItems: 'flex-end' },
  verified: { overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14,
    color: '#087263', backgroundColor: '#E4F4EF', fontFamily: authFonts.bold, fontSize: 11, letterSpacing: .25 },
  unverified: { backgroundColor: authColors.soft, color: authColors.muted },
  avatar: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff',
    marginTop: -38, marginLeft: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: authColors.soft },
  portrait: { width: '100%', height: '100%' },
  identity: { minHeight: 70, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 12, gap: 4, justifyContent: 'center' },
  name: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 19, lineHeight: 25 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 18 },
  stats: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  stat: { flex: 1, minWidth: 0, minHeight: 67, backgroundColor: authColors.soft, borderRadius: 16,
    paddingVertical: 10, paddingHorizontal: 12, justifyContent: 'center' },
  statValue: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 22, lineHeight: 28, letterSpacing: -.88 },
  statLabel: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 11, lineHeight: 16 },
  medicalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 24 },
  cardTitle: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14, lineHeight: 21 },
  medicalPill: { overflow: 'hidden', fontFamily: authFonts.bold, fontSize: 11.5, color: authColors.ink,
    paddingHorizontal: 9, paddingVertical: 4, backgroundColor: 'rgba(17,17,19,.08)', borderRadius: 99 },
  medicalFields: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 18, marginTop: 12, minHeight: 57 },
  medicalField: { gap: 2 },
  medicalValue: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 21 },
  blood: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 34, lineHeight: 36, letterSpacing: -1.4 },
  pair: { flexDirection: 'row', gap: 10 },
  contactCard: { flex: 1, minHeight: 127, backgroundColor: 'rgba(230,228,250,.62)' },
  nearbyCard: { flex: 1, minHeight: 127, backgroundColor: 'rgba(214,240,230,.62)' },
  contactPhotos: { minHeight: 34, flexDirection: 'row', marginTop: 12, marginBottom: 6, paddingRight: 8 },
  contactPhoto: { width: 34, height: 34, marginRight: -8, borderRadius: 17, borderColor: '#fff', borderWidth: 2,
    backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  retryNearby: { minHeight: 38, justifyContent: 'center', alignSelf: 'flex-start' },
  retryNearbyLabel: { fontFamily: authFonts.semibold, color: '#0A6B5E', textDecorationLine: 'underline', fontSize: 13 },
  guardianCount: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 36, lineHeight: 40,
    letterSpacing: -1.5, marginTop: 10, marginBottom: 1 },
});
