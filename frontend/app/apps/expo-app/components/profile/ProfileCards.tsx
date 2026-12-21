import { ShieldCheck } from 'lucide-react-native';
import { GlassButton, GlassSurface } from '../ui/GlassSurface';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';

const empty = '—';

type ProfileCardsProps = {
  name: string; location: string; verified: boolean; avatar?: ImageSourcePropType; onAvatarError?: () => void;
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
  name, location, verified, avatar, onAvatarError,
  blood, allergies, conditions, medicalShared, contactCount, contactPhotos, nearby, nearbyMessage, onRetryNearby, onOpenAccount, onMedicalId, onContacts,
}: ProfileCardsProps) {
  return <View style={styles.cards}>
    <GlassButton variant="panel" disabled={!onOpenAccount} accessibilityRole="button"
      accessibilityLabel={'Open account details for ' + name}
      accessibilityHint={verified ? 'Verified citizen' : 'Identity unverified'}
      onPress={onOpenAccount} style={styles.identityCard}>
      <View style={styles.avatar}>
        {avatar ? <Image source={avatar} onError={onAvatarError} fadeDuration={0} style={styles.portrait} resizeMode="cover" />
          : <HomeIcon name="profile" size={28} color={authColors.muted} />}
      </View>
      <View style={styles.identity}>
        <View style={styles.nameRow}>
          <Text accessibilityRole="header" style={styles.name}>{name}</Text>
          {verified && <ShieldCheck size={19} color="#087263" />}
        </View>
        <Text style={styles.muted} numberOfLines={2}>{location}</Text>
        {!verified && <Text style={styles.muted}>Unverified</Text>}
      </View>
      <HomeIcon name="next" size={18} color={authColors.muted} />
    </GlassButton>
    <GlassButton variant="card" style={styles.card} accessibilityRole={onMedicalId ? "button" : undefined} onPress={onMedicalId}>
      <View style={styles.medicalHeader}>
        <Text style={styles.cardTitle}>Medical ID</Text>
        {medicalShared && <Text style={styles.medicalPill}>Shown to guardians</Text>}
      </View>
      <View style={styles.medicalFields}>
        <MedicalField label="Blood" value={blood} emphasis />
        <MedicalField label="Allergies" value={allergies} />
        <MedicalField label="Conditions" value={conditions} />
      </View>
    </GlassButton>
    <View style={styles.pair}>
      <GlassButton variant="card" tone="lavender" style={[styles.card, styles.contactCard]} accessibilityRole={onContacts ? "button" : undefined} onPress={onContacts}>
        <Text style={styles.cardTitle}>Contacts</Text>
        <View style={styles.contactPhotos}>
          {contactPhotos?.length ? contactPhotos.map((photo, index) => (
            <Image key={index} source={photo} resizeMode="cover" fadeDuration={0} style={styles.contactPhoto} />
          )) : contactCount > 0 && <View style={styles.contactPhoto}><HomeIcon name="profile" size={17} color={authColors.muted} /></View>}
        </View>
        <Text style={styles.muted}>{contactCount} added</Text>
      </GlassButton>
      <GlassSurface variant="card" tone="mint" style={[styles.card, styles.nearbyCard]}>
        <Text style={styles.cardTitle}>Nearby</Text>
        <Text style={styles.guardianCount}>{nearby?.count ?? empty}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {nearby ? `guardians in ${nearby.radius_km} km` : nearbyMessage ?? 'Location unavailable'}
        </Text>
        {onRetryNearby && <Pressable accessibilityRole="button" accessibilityLabel="Retry nearby guardian count"
          onPress={onRetryNearby} hitSlop={{ top: 6, bottom: 6, left: 8, right: 18 }} style={styles.retryNearby}>
          <Text style={styles.retryNearbyLabel}>Retry</Text>
        </Pressable>}
      </GlassSurface>
    </View>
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
  card: { borderRadius: 24, padding: 20 },
  identityCard: { borderRadius: 28, paddingHorizontal: 20, paddingVertical: 18,
    flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: '#fff', flexShrink: 0,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: authColors.soft },
  portrait: { width: '100%', height: '100%' },
  identity: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: authFonts.heading, color: authColors.ink, fontSize: 27, lineHeight: 30, letterSpacing: -.9 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 18 },
  medicalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 24 },
  cardTitle: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14, lineHeight: 21 },
  medicalPill: { overflow: 'hidden', fontFamily: authFonts.bold, fontSize: 11.5, color: authColors.ink,
    paddingHorizontal: 9, paddingVertical: 4, backgroundColor: 'rgba(17,17,19,.08)', borderRadius: 99 },
  medicalFields: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 18, marginTop: 12, minHeight: 57 },
  medicalField: { gap: 2 },
  medicalValue: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 21 },
  blood: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 34, lineHeight: 36, letterSpacing: -1.4 },
  pair: { flexDirection: 'row', gap: 10 },
  contactCard: { flex: 1, minHeight: 127 },
  nearbyCard: { flex: 1, minHeight: 127 },
  contactPhotos: { minHeight: 34, flexDirection: 'row', marginTop: 12, marginBottom: 6, paddingRight: 8 },
  contactPhoto: { width: 34, height: 34, marginRight: -8, borderRadius: 17, borderColor: '#fff', borderWidth: 2,
    backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  retryNearby: { minHeight: 38, justifyContent: 'center', alignSelf: 'flex-start' },
  retryNearbyLabel: { fontFamily: authFonts.semibold, color: '#0A6B5E', textDecorationLine: 'underline', fontSize: 13 },
  guardianCount: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 36, lineHeight: 40,
    letterSpacing: -1.5, marginTop: 10, marginBottom: 1 },
});
