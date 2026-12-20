import type { ReactNode } from 'react';
import { Pressable, Platform, StyleSheet, View, type PressableProps, type ViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { GlassBackdrop } from './GlassBackdrop';
import { getGlassCss, type GlassCardTint, type GlassVariant } from './glassMaterial';

type SurfaceProps = { variant?: GlassVariant; tone?: GlassCardTint };
const web = Platform.OS === 'web';

export function GlassSurface({ children, style, variant = 'control', tone, surfaceRef, overMap, ...props }: ViewProps & SurfaceProps & { surfaceRef?: React.Ref<View>; overMap?: boolean }) {
  return (
    <View {...props} ref={surfaceRef} style={[styles.surface, web && getGlassCss(variant, tone), style]}>
      {!web && <GlassBackdrop variant={variant} tone={tone} overMap={overMap} />}
      {children}
    </View>
  );
}

export function GlassButton({ children, style, variant = 'control', tone, ...props }: Omit<PressableProps, 'children' | 'style'> & SurfaceProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable {...props} style={[styles.surface, web && getGlassCss(variant, tone), style]}>
      {!web && <GlassBackdrop variant={variant} tone={tone} />}
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,.75)' },
});
