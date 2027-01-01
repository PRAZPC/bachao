import { useId, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView, type BlurViewProps } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { getGlassMaterial, glassCardTints, mapGlassTint, white, type GlassCardTint, type GlassVariant } from './glassMaterial';

const android = Platform.OS === 'android';

export function GlassBackdrop({ variant, tone, overMap = false, blurTarget }: { variant: GlassVariant; tone?: GlassCardTint; overMap?: boolean } & Pick<BlurViewProps, 'blurTarget'>) {
  const material = getGlassMaterial(variant);
  const id = 'glass-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const radians = ((material.angle ?? 0) * Math.PI) / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const halfSpan = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={material.stops ? ({ nativeEvent: { layout } }) => {
        setSize(previous => previous.width === layout.width && previous.height === layout.height ? previous : {
          width: layout.width,
          height: layout.height,
        });
      } : undefined}
    >
      {(!android || (material.androidBlur && blurTarget)) && (
        <BlurView
          intensity={android ? 1 : material.blur}
          blurReductionFactor={1 / material.blur}
          tint={android ? 'default' : 'regular'}
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tone ? glassCardTints[tone] : white(overMap ? mapGlassTint.fill : material.fill) }]} />
      {material.stops && width > 0 && height > 0 && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={id} gradientUnits="userSpaceOnUse"
              x1={width / 2 - dx * halfSpan} y1={height / 2 - dy * halfSpan}
              x2={width / 2 + dx * halfSpan} y2={height / 2 + dy * halfSpan}>
              {material.stops.map(([position, opacity]) => (
                <Stop key={position} offset={position} stopColor="white" stopOpacity={overMap ? opacity * mapGlassTint.gradientOpacity : opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id})`} />
        </Svg>
      )}
      {variant !== 'profileSheet' && variant !== 'profileScrim' && (
        <View style={[StyleSheet.absoluteFill, styles.highlight, material.bottomHighlight && styles.bottom]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  highlight: { borderTopWidth: 1.5, borderTopColor: '#fff' },
  bottom: { borderBottomWidth: 1, borderBottomColor: white(.4) },
});
