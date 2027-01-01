import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { AuthReveal } from '../auth/AuthReveal';
import { HomeGlass } from '../home/HomeGlass';
import { HomeIcon } from '../home/HomeIcon';
import Svg, { Defs, Rect, LinearGradient, Stop } from 'react-native-svg';
import { demoServicePlaces } from './demoServicePlaces';
import { ServiceDirections } from './ServiceDirections';
import { FirstAidSheet, type FirstAidTopic } from './FirstAidSheet';
import {
  callNow, featuredPhotoForPlace, firstAid, helplines, nearbyPlaces, photoForPlace, placeDetail, serviceArt, serviceFilters,
  type DirectoryPlace, type ServiceFilter, type ServiceKind, type ServiceLocation,
} from './serviceDirectory';

export function ServiceDirectory({ top, bottom, reduced, animateEntrance = true, location, locating, locationDenied, onRefreshLocation, demo = false, offline = false, onEmergency, onDirections, onShare, sharing }: {
  top: number; bottom: number; reduced: boolean; animateEntrance?: boolean; location: ServiceLocation | null; locating: boolean;
  locationDenied: boolean; onRefreshLocation: () => void;
  demo?: boolean; offline?: boolean; onEmergency: () => void; onDirections?: (place: DirectoryPlace) => void; onShare?: () => void; sharing?: boolean;
}) {
  const reduceEntrance = reduced || !animateEntrance;
  const [selected, setSelected] = useState<ServiceFilter>('All');
  const [aidTopic, setAidTopic] = useState<FirstAidTopic | null>(null);
  const [destination, setDestination] = useState<DirectoryPlace | null>(null);
  const openDirections = onDirections ?? setDestination;
  const places = useMemo(() => location ? nearbyPlaces(location) : [], [location]);
  const matching = demo ? demoServicePlaces(selected) : places
    .filter(place => selected === 'All' || place.category === selected)
    .map(place => ({ ...place, detail: placeDetail(place) }));

  function call(number?: string) {
    if (demo) {
      Alert.alert('Sample directory', 'Demo calls stay inside Bachao.');
      return;
    }
    if (number) {
      void Linking.openURL('tel:' + number)
        .catch(() => Alert.alert('Could not open the phone app', 'Dial ' + number + ' directly.'));
    }
  }
  const [nearest, ...others] = matching.slice(0, 4);

  return (
    <View style={styles.screen}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs><LinearGradient id="services-map-tint" y2="100%" x2="0%">
            <Stop offset="0%" stopColor="#F7F5F0" stopOpacity={0.5} />
            <Stop offset="28%" stopColor="#F7F5F0" stopOpacity={0.12} />
            <Stop offset="55%" stopColor="#F7F5F0" stopOpacity={0} />
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill="url(#services-map-tint)" />
        </Svg>
      </View>
      <ScrollView accessibilityLabel="Services directory" showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
        <AuthReveal active reduced={reduceEntrance} delay={0} duration={800}>
          <HomeGlass panel style={styles.titlePanel}><Text accessibilityRole="header" style={styles.title}>Services</Text></HomeGlass>
        </AuthReveal>
        <Panel title="Call now" detail="Free, one tap" reduced={reduceEntrance} order={1}>
          <View style={styles.callTiles}>
            {callNow.map(({ name, number, art, scale }) => (
              <ServiceButton key={number} accessibilityRole="button" accessibilityLabel={'Call ' + name + ', ' + number}
                onPress={() => call(number)} style={styles.tile}>
                <View pointerEvents="none" style={styles.tileArt}>
                  <Image source={art} resizeMode="contain" fadeDuration={0}
                    style={[styles.fullImage, { transform: [{ scale }] }]} />
                </View>
                <Text style={styles.tileName}>{name}</Text>
                <Text style={styles.tileNumber}>{number}</Text>
              </ServiceButton>
            ))}
          </View>
        </Panel>
        <Panel title="More helplines" detail="Tap to call" reduced={reduceEntrance} order={2}>
          <View style={styles.list}>
            {helplines.map(({ name, number, detail }, index) => (
              <ServiceButton key={number} accessibilityRole="button" accessibilityLabel={'Call ' + name + ', ' + number}
                onPress={() => call(number)} style={[styles.row, index > 0 && styles.rowDivider]}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{name}</Text>
                  <Text style={styles.muted}>{detail}</Text>
                </View>
                <Text style={styles.helplineNumber}>{number}</Text>
              </ServiceButton>
            ))}
          </View>
        </Panel>
        <Panel title="Nearby" reduced={reduceEntrance} order={3}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail}
            contentContainerStyle={styles.filterRail}>
            {serviceFilters.map(filter => (
              <Pressable key={filter} accessibilityRole="button" accessibilityState={{ selected: filter === selected }}
                aria-pressed={filter === selected}
                onPress={() => setSelected(filter)} style={[styles.filter, filter === selected && styles.filterActive]}>
                <Text style={[styles.filterLabel, filter === selected && styles.filterLabelActive]}>{filter}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {nearest ? (
            <>
              <View style={styles.feature}>
                <PlaceImage place={nearest} featured />
                <View style={styles.featureCopy}>
                  <Text style={styles.featureTitle}>{nearest.name}</Text>
                  <Text style={styles.featureDetail}>{nearest.detail}</Text>
                  <View style={styles.featureActions}>
                    {!!nearest.phone && <ServiceButton accessibilityRole="button" accessibilityLabel={'Call ' + nearest.name}
                      onPress={() => call(nearest.phone)} style={[styles.featureAction, styles.featureCall]}>
                      <Text style={[styles.actionLabel, styles.primaryLabel]}>Call</Text>
                    </ServiceButton>}
                    {'latitude' in nearest && <ServiceButton accessibilityRole="button"
                      accessibilityLabel={'Directions to ' + nearest.name}
                      onPress={() => openDirections(nearest)} style={[styles.featureAction, styles.featureDirections]}>
                      <Text style={styles.actionLabel}>Directions</Text>
                    </ServiceButton>}
                  </View>
                </View>
              </View>
              {others.length ? <View style={styles.list}>
                {others.map((place, index) => (
                  <View key={place.id} style={[styles.row, index > 0 && styles.rowDivider]}>
                    <ServiceButton accessibilityRole={place.phone ? 'button' : undefined}
                      accessibilityLabel={place.phone ? 'Call ' + place.name : undefined}
                      disabled={!place.phone} onPress={() => call(place.phone)} style={styles.listing}>
                      <PlaceImage place={place} />
                      <View style={styles.rowCopy}>
                        <Text style={styles.rowTitle}>{place.name}</Text>
                        <Text style={styles.muted}>{place.detail}</Text>
                      </View>
                      {!!place.phone && <View style={styles.callIcon}><HomeIcon name="call" /></View>}
                    </ServiceButton>
                    {'latitude' in place && <ServiceButton accessibilityRole="button"
                      accessibilityLabel={'Directions to ' + place.name}
                      onPress={() => openDirections(place)} style={styles.callIcon}>
                      <HomeIcon name="directions" size={18} />
                    </ServiceButton>}
                  </View>
                ))}
              </View> : <Text style={styles.muted}>Nothing else within 3 km.</Text>}
            </>
          ) : locating ? (
            <View accessibilityLabel="Finding your location" accessibilityRole="progressbar">
              {[1, 2, 3].map(item => <View key={item} style={styles.nearbySkeleton} />)}
            </View>
          ) : location ? (
            <View style={[styles.list, styles.row]}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>
                  No {({ All: 'services', Hospitals: 'hospitals', Police: 'police stations',
                    Pharmacy: 'pharmacies', Fire: 'fire stations' })[selected]} within 3 km
                </Text>
                <Text style={styles.muted}>{selected === 'All' ? 'Call a helpline above.' : 'Try All, or call a helpline above.'}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.nearbyNotice}>
              <HomeIcon name="warning" color="#8A2412" />
              <View style={styles.rowCopy}>
                <Text style={styles.nearbyNoticeText}>{locationDenied
                  ? 'Location is off, so Nearby can’t sort by distance. Helplines above still work.'
                  : 'Couldn’t find your location.'}</Text>
                <Pressable accessibilityRole="button" onPress={locationDenied
                  ? () => void Linking.openSettings().catch(() => Alert.alert('Open device settings', 'Allow location access for Bachau.'))
                  : onRefreshLocation}>
                  <Text style={[styles.nearbyNoticeText, styles.nearbyRetry]}>{locationDenied ? 'Turn on' : 'Try again'}</Text>
                </Pressable>
              </View>
            </View>
          )}
          {!demo && <Text accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => {})}
            style={styles.attribution}>© OpenStreetMap contributors</Text>}
        </Panel>
        <Panel title="First aid" detail="Guides awaiting review" reduced={reduceEntrance} order={4}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail}
            contentContainerStyle={styles.aidRail} decelerationRate="fast" snapToInterval={150} disableIntervalMomentum>
            {firstAid.map(item => <ServiceButton key={item.title} accessibilityRole="button"
              accessibilityLabel={item.title + ' first aid'} onPress={() => setAidTopic(item.title)} style={styles.aidCard}>
              <Image source={item.image} resizeMode="cover" fadeDuration={0} style={styles.aidPhoto} />
              <Text style={styles.aidTitle}>{item.title}</Text>
              {demo && <Text style={styles.aidTime}>{item.time}</Text>}
            </ServiceButton>)}
          </ScrollView>
        </Panel>
        <AuthReveal active reduced={reduceEntrance} delay={350} duration={800}>
          <HomeGlass panel style={[styles.panel, styles.sharePanel]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>Share live location</Text>
              <Text style={styles.muted}>{demo ? 'With my 3 emergency contacts' : sharing ? 'Sharing with emergency contacts' : onShare ? 'With emergency contacts' : 'Sign in to share'}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Share live location" disabled={!onShare}
              accessibilityState={{ disabled: !onShare }} onPress={onShare} style={[styles.shareButton, (demo || sharing) && styles.demoSharing]}>
              <Text style={[styles.actionLabel, (demo || sharing) && styles.filterLabelActive]}>{demo || sharing ? 'Sharing' : 'Share'}</Text>
            </Pressable>
          </HomeGlass>
        </AuthReveal>
      </ScrollView>
      {aidTopic && <FirstAidSheet topic={aidTopic} reduced={reduceEntrance}
        onClose={() => setAidTopic(null)} onCall={() => call(callNow[0].number)} />}
      <Modal visible={!!destination} animationType={reduced ? 'none' : 'fade'} statusBarTranslucent
        onRequestClose={() => setDestination(null)}>
        {destination && <ServiceDirections place={destination} offline={offline} reduced={reduced}
          onBack={() => setDestination(null)} onCall={call}
          onEmergency={() => {
            setDestination(null);
            onEmergency();
          }} />}
      </Modal>
    </View>
  );
}

function ServiceButton({ style, ...props }: Omit<PressableProps, 'style'> & { style: StyleProp<ViewStyle> }) {
  const [pressed, setPressed] = useState(false);
  return <Pressable {...props} style={[style, pressed && styles.pressed]}
    onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} />;
}

function Panel({ title, detail, order, reduced, children }: {
  title: string; detail?: string; order: number; reduced: boolean; children: ReactNode;
}) {
  return <AuthReveal active reduced={reduced} delay={order * 70} duration={800}>
    <HomeGlass panel style={styles.panel}>
      <View style={styles.panelHeader}>
        <Text accessibilityRole="header" style={styles.panelTitle}>{title}</Text>
        {detail && <Text style={styles.muted}>{detail}</Text>}
      </View>
      {children}
    </HomeGlass>
  </AuthReveal>;
}

function PlaceImage({ place, featured = false }: { place: { name: string; category: ServiceKind }; featured?: boolean }) {
  const featuredPhoto = featured ? featuredPhotoForPlace(place.name, place.category) : null;
  const photo = featuredPhoto ? featuredPhoto.source : photoForPlace(place.name);
  return <View style={featured ? styles.featurePhoto : styles.thumbnail}>
    <Image source={photo ?? serviceArt[place.category]} resizeMode={photo ? 'cover' : 'contain'} fadeDuration={0}
      style={photo ? styles.fullImage : styles.illustration} />
    {featuredPhoto?.isPlaceholder && (
      <Text accessibilityLabel="Illustrative photo. This is not a photo of this location."
        style={styles.placeholderPhotoLabel}>Illustrative photo</Text>
    )}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fullImage: { width: '100%', height: '100%' },
  content: { paddingHorizontal: 14, gap: 12 },
  titlePanel: { alignSelf: 'flex-start', borderRadius: 24, paddingVertical: 8, paddingHorizontal: 18 },
  title: { fontFamily: authFonts.heading, fontSize: 28, lineHeight: 30, letterSpacing: -.98, color: authColors.ink },
  panel: { borderRadius: 28, padding: 14 },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginHorizontal: 2, marginBottom: 12, gap: 6 },
  panelTitle: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 17, lineHeight: 20 },
  muted: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 12, lineHeight: 17 },
  callTiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, minHeight: 122, justifyContent: 'flex-end', backgroundColor: '#fff',
    borderRadius: 22, padding: 12, overflow: 'hidden', elevation: 2,
    shadowColor: '#111113', shadowOpacity: .08, shadowRadius: 9, shadowOffset: { width: 0, height: 4 } },
  pressed: { transform: [{ scale: .97 }] },
  tileArt: { position: 'absolute', top: 6, left: 6, right: 6, height: 64 },
  tileName: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 13, lineHeight: 15 },
  tileNumber: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 22, lineHeight: 26 },
  list: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 11, paddingHorizontal: 2, gap: 12 },
  rowDivider: { borderTopWidth: 1, borderColor: authColors.line },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 15, lineHeight: 20 },
  helplineNumber: { fontFamily: authFonts.wordmark, color: authColors.ink, fontSize: 21, lineHeight: 25 },
  rail: { marginHorizontal: -14 },
  filterRail: { paddingHorizontal: 14, gap: 8, paddingBottom: 12 },
  filter: { minHeight: 38, paddingHorizontal: 16, borderRadius: 19, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: 'rgba(255,255,255,.75)', justifyContent: 'center' },
  filterActive: { backgroundColor: '#FBE4D8', borderColor: '#F2C5B3' },
  filterLabel: { color: authColors.ink, fontFamily: authFonts.semibold, fontSize: 14 },
  nearbySkeleton: { height: 48, borderRadius: 16, marginBottom: 8, backgroundColor: 'rgba(17,17,19,.06)' },
  nearbyNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14,
    paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#FBE1DA' },
  nearbyNoticeText: { fontFamily: authFonts.semibold, color: '#8A2412', fontSize: 12.5, lineHeight: 17 },
  nearbyRetry: { textDecorationLine: 'underline', fontFamily: authFonts.bold, paddingVertical: 5 },
  filterLabelActive: { color: '#A8301A' },
  feature: { marginBottom: 4 },
  featurePhoto: { height: 132, borderRadius: 22, overflow: 'hidden', backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  placeholderPhotoLabel: { position: 'absolute', left: 8, bottom: 8, maxWidth: '90%', borderRadius: 12,
    paddingHorizontal: 8, paddingVertical: 4, backgroundColor: authColors.ink, color: '#fff',
    fontFamily: authFonts.semibold, fontSize: 12 },
  thumbnail: { width: 54, height: 54, borderRadius: 14, overflow: 'hidden', backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  illustration: { height: '82%', width: '76%' },
  featureCopy: { paddingTop: 12, paddingHorizontal: 2, paddingBottom: 4 },
  featureTitle: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 19, lineHeight: 23, letterSpacing: -.38, marginTop: 6 },
  featureDetail: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 18, marginTop: 2, marginBottom: 12 },
  featureActions: { flexDirection: 'row', gap: 12 },
  featureAction: { flex: 1, minHeight: 48, borderRadius: 24, paddingHorizontal: 8,
    alignItems: 'center', justifyContent: 'center' },
  featureCall: { backgroundColor: authColors.red },
  featureDirections: { backgroundColor: authColors.soft },
  listing: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionLabel: { fontFamily: authFonts.bold, fontSize: 14, textAlign: 'center', color: authColors.ink },
  primaryLabel: { color: '#fff' },
  callIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: authColors.soft, alignItems: 'center', justifyContent: 'center' },
  attribution: { fontFamily: authFonts.body, fontSize: 10, color: authColors.muted, marginTop: 8 },
  aidRail: { paddingHorizontal: 14, paddingBottom: 2, gap: 10 },
  aidCard: { width: 140, borderWidth: 1, borderColor: authColors.line, borderRadius: 22,
    overflow: 'hidden', backgroundColor: 'rgba(255,255,255,.75)' },
  aidPhoto: { width: '100%', height: 96 },
  aidTitle: { fontFamily: authFonts.bold, color: authColors.ink, fontSize: 14, lineHeight: 21, paddingTop: 10, paddingHorizontal: 12, paddingBottom: 2 },
  aidTime: { fontFamily: authFonts.body, fontSize: 12, lineHeight: 18, color: authColors.muted, paddingHorizontal: 12, paddingBottom: 12 },
  sharePanel: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  demoSharing: { backgroundColor: '#FBE4D8' },
  shareButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: 'rgba(17,17,19,.07)', alignItems: 'center', justifyContent: 'center' },
});
