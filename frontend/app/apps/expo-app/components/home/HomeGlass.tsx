import { type ReactNode } from 'react';
import { Platform, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export function HomeGlass({ children, style, sheet = false, panel = false }: {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  sheet?: boolean;
  panel?: boolean;
}) {
  return (
    <View style={[styles.surface, Platform.OS === 'web' && styles.webBlur, style]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Platform.OS === 'ios' && (
          <BlurView tint="light" intensity={58}
            style={StyleSheet.absoluteFill} />
        )}
        <View style={[StyleSheet.absoluteFillObject, panel ? styles.panelFill : sheet ? styles.sheetFill : styles.fill,
          !panel && Platform.OS === 'android' && (sheet ? styles.androidSheet : styles.androidFill)]} />
        {!panel && <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={sheet ? 'home-sheet-white' : 'home-glass-white'} x2="100%" y2="100%">
              <Stop offset="0%" stopColor="white" stopOpacity={sheet ? 0.7 : 0.6} />
              <Stop offset="45%" stopColor="white" stopOpacity={sheet ? 0.5 : 0.1} />
              <Stop offset="100%" stopColor="white" stopOpacity={0.34} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={sheet ? 'url(#home-sheet-white)' : 'url(#home-glass-white)'} />
        </Svg>}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)' },
  webBlur: { backdropFilter: 'blur(30px) saturate(2.1) brightness(1.04)' } as ViewStyle,
  panelFill: { backgroundColor: 'rgba(255,255,255,0.68)' },
  fill: { backgroundColor: 'rgba(250,249,247,0.32)' },
  sheetFill: { backgroundColor: 'rgba(250,249,247,0.58)' },
  // Android blur captures the whole window for each surface over the WebView.
  androidFill: { backgroundColor: 'rgba(250,249,247,0.69)' },
  androidSheet: { backgroundColor: 'rgba(250,249,247,0.78)' },
});
