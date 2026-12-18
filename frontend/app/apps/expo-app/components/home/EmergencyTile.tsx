import { Animated, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import type { HomeCategory } from '../../app/data/homeEmergencies';

const cardShadow = require('../../assets/images/home/card-shadow.webp');
const web = Platform.OS === 'web';
export const emergencyTileHeight = 102;

export function EmergencyTile({ category, artOpacity, onArtLoad, onPress }: {
  category: HomeCategory; artOpacity: Animated.Value;
  onArtLoad: (key: HomeCategory['key']) => void; onPress: () => void;
}) {
  return (
    <View style={styles.slot}>
      <Pressable accessibilityRole="button" accessibilityLabel={category.title} onPress={onPress}>
        {({ pressed }) => (
          <View style={pressed && styles.pressed}>
            {!web && !pressed && (
              <View pointerEvents="none" style={styles.shadowBounds}>
                <Image source={cardShadow} resizeMode="stretch" fadeDuration={0} style={styles.shadow} />
              </View>
            )}
            <View style={[styles.card, web && !pressed && styles.webShadow, pressed && styles.tint]}>
              <Animated.Image source={category.tile} resizeMode="contain" fadeDuration={0}
                onLoadEnd={() => onArtLoad(category.key)} style={[styles.art, { opacity: artOpacity }]} />
              <Text style={styles.label}>{category.title}</Text>
            </View>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { flex: 1, minWidth: 0 },
  card: {
    height: emergencyTileHeight, borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(17,17,19,0.10)',
    justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 14, backgroundColor: '#fff', overflow: 'hidden',
  },
  webShadow: { boxShadow: '0 2px 0 rgba(17,17,19,0.07), 0 8px 18px rgba(17,17,19,0.07)' },
  // Bake the soft shadow so a hardware elevation shadow cannot flash through the entrance fade.
  shadowBounds: { position: 'absolute', left: -20, right: -20, top: -14, bottom: -28 },
  shadow: { width: '100%', height: '100%' },
  tint: { backgroundColor: authColors.soft },
  pressed: { transform: [{ scale: 0.97 }] },
  art: { position: 'absolute', right: -12, top: -44, width: 160, height: 160 },
  label: { fontFamily: authFonts.bold, fontSize: 16, color: authColors.ink, lineHeight: 24, includeFontPadding: false },
});
