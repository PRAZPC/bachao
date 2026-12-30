import { useId, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView, type BlurViewProps } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const android = Platform.OS === 'android';
const blurRadius = 22;

// Android's intensity also adds a tint. Control the blur radius independently of the glass tint.
const androidIntensity = 1;

export function BadgeGlass({ blurTarget }: Pick<BlurViewProps, 'blurTarget'>) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const halfSpan = (width + height) / 4;

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      <BlurView
        intensity={android ? androidIntensity : blurRadius}
        blurReductionFactor={androidIntensity / blurRadius}
        tint="default"
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      {width > 0 && height > 0 && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient
              id={gradientId}
              gradientUnits="userSpaceOnUse"
              x1={width / 2 - halfSpan}
              y1={height / 2 - halfSpan}
              x2={width / 2 + halfSpan}
              y2={height / 2 + halfSpan}
            >
              <Stop offset="0%" stopColor="white" stopOpacity={0.82} />
              <Stop offset="100%" stopColor="white" stopOpacity={0.58} />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${gradientId})`} />
          <Rect width={width} height={1.5} fill="white" />
        </Svg>
      )}
    </View>
  );
}
