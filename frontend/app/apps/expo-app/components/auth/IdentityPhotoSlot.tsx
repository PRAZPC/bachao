import { useEffect, useRef } from 'react';
import {
  Animated, Easing, Image, type ImageSourcePropType, Pressable, StyleSheet, Text, View,
} from 'react-native';

import { authColors, authFonts } from '../../app/config/authTheme';

export const identityScanDuration = 1000;
const thumbnailSize = 72;

export function IdentityPhotoSlot({ title, subtitle, guide, uri, scanning, rejected, reduced, disabled, onPress }: {
  title: string;
  subtitle: string;
  guide: ImageSourcePropType;
  uri: string | null;
  scanning: boolean;
  rejected?: boolean;
  reduced: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const scan = useRef(new Animated.Value(0)).current;
  const added = !!uri && !scanning;

  useEffect(() => {
    if (!scanning || reduced) return;
    scan.setValue(0);
    const sweep = Animated.timing(scan, {
      toValue: 1, duration: identityScanDuration, easing: Easing.inOut(Easing.ease), useNativeDriver: true,
    });
    sweep.start();
    return () => sweep.stop();
  }, [reduced, scan, scanning]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={added ? 'Added. Tap to replace.' : subtitle}
      accessibilityState={{ disabled, busy: scanning }}
      disabled={disabled}
      onPress={onPress}
    >
      <View style={[styles.slot, added && styles.added, scanning && styles.scanning, rejected && styles.rejected]}>
        <View style={styles.thumbnail}>
          <Image
            source={added && uri ? { uri } : guide}
            resizeMode={added ? 'cover' : 'contain'}
            style={styles.image}
          />
          {scanning && !reduced && (
            <Animated.View
              pointerEvents="none"
              style={[styles.scan, {
                transform: [{ translateY: scan.interpolate({
                  inputRange: [0, 0.5, 1], outputRange: [0, thumbnailSize - 2, 0],
                }) }],
              }]}
            />
          )}
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{added ? 'Added' : subtitle}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    minHeight: 96, paddingHorizontal: 12, paddingVertical: 10.5, gap: 14,
    flexDirection: 'row', alignItems: 'center', backgroundColor: authColors.white,
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(17,17,19,0.2)', borderRadius: 26,
  },
  added: {
    backgroundColor: '#E4F4EF', borderWidth: 1, borderStyle: 'solid', borderColor: authColors.teal,
    paddingHorizontal: 12.5, paddingVertical: 11,
  },
  scanning: { borderColor: authColors.red },
  rejected: { borderColor: authColors.error, backgroundColor: '#FBE1DA' },
  thumbnail: { width: thumbnailSize, height: thumbnailSize, borderRadius: 20, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  scan: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: authColors.red },
  copy: { flex: 1, minWidth: 0 },
  title: { color: authColors.ink, fontFamily: authFonts.heading, fontSize: 16, lineHeight: 19, letterSpacing: -0.32 },
  subtitle: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 11.67, lineHeight: 17.5, marginTop: 3 },
});
