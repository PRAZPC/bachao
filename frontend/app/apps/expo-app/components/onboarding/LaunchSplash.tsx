import { useEffect, useId, useState } from 'react';
import { Easing, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { ClipPath, Defs, FeGaussianBlur, Filter, G, Path, Text } from 'react-native-svg';

import { entryColors, entryFonts } from '../../app/config/entryTheme';
import { paperWavePath, splashTiming, tideLayers, tidePath } from './splashMotion';

const easeRise = Easing.bezier(0.45, 0.05, 0.3, 1);
const easeReveal = Easing.bezier(0.22, 1, 0.36, 1);
const easeFade = Easing.bezier(0.42, 0, 0.58, 1);
const progress = (elapsed: number, delay: number, duration: number) =>
  Math.min(1, Math.max(0, (elapsed - delay) / duration));

export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [elapsed, setElapsed] = useState(0);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paperId = `${id}paper`;
  const whiteBlurId = `${id}white`;
  const darkBlurId = `${id}dark`;

  useEffect(() => {
    const started = performance.now();
    let frame: number;

    function draw() {
      const time = performance.now() - started;
      if (time >= splashTiming.finish) {
        onDone();
        return;
      }
      setElapsed(time);
      frame = requestAnimationFrame(draw);
    }

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [onDone]);

  const high = Math.max(height, 900);
  const rise = easeRise(progress(elapsed, splashTiming.riseDelay, splashTiming.riseDuration));
  const reveal = easeReveal(progress(elapsed, splashTiming.revealDelay, splashTiming.revealDuration));
  const fade = easeFade(progress(elapsed, splashTiming.fadeStart, 1000));
  const y = high + (-60 - high) * rise;
  const x = elapsed >= splashTiming.fadeStart ? 0 : -195 * ((elapsed % 1400) / 1400);
  const wave = paperWavePath(width, height, x, y);
  const wordmark = {
    x: width / 2,
    y: height / 2 + 18,
    fontFamily: entryFonts.wordmark,
    fontSize: 54,
    textAnchor: 'middle' as const,
    letterSpacing: -2.7,
  };

  const darkWordmark = (
    <Text
      {...wordmark} fill="#111" opacity={1 - fade}
      filter={fade > 0 ? `url(#${darkBlurId})` : undefined}
    >
      Bachau
    </Text>
  );
  const fullyCovered = y + 42 < wordmark.y - wordmark.fontSize;

  return (
    <View
      style={[styles.screen, elapsed >= splashTiming.fadeStart && styles.paper]}
      accessibilityLabel="Bachau"
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
    >
      <StatusBar style={elapsed >= splashTiming.statusBarChange ? 'dark' : 'light'} />
      {width > 0 && height > 0 && (
        <Svg width={width} height={Math.ceil(height) + 1} style={StyleSheet.absoluteFill}>
          <Defs>
            <ClipPath id={paperId}>
              <Path d={wave} />
            </ClipPath>
            <Filter id={whiteBlurId} x="-50%" y="-50%" width="200%" height="200%">
              <FeGaussianBlur stdDeviation={16 * (1 - reveal)} />
            </Filter>
            <Filter id={darkBlurId} x="-50%" y="-50%" width="200%" height="200%">
              <FeGaussianBlur stdDeviation={14 * fade} />
            </Filter>
          </Defs>
          <Text
            {...wordmark} fill={entryColors.white} opacity={reveal}
            filter={reveal < 1 ? `url(#${whiteBlurId})` : undefined}
          >
            Bachau
          </Text>
          {tideLayers.map((layer) => {
            const phase = (elapsed % layer.duration) / layer.duration;
            const left = -width * (layer.reverse ? 1 - phase : phase);
            return (
              <Path
                key={layer.duration} d={tidePath(layer, width * 2, left, y + layer.top)}
                fill={entryColors.white} fillOpacity={layer.opacity}
              />
            );
          })}
          <Path d={wave} fill={entryColors.paper} />
          {fullyCovered ? darkWordmark : <G clipPath={`url(#${paperId})`}>{darkWordmark}</G>}
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: entryColors.red },
  paper: { backgroundColor: entryColors.paper },
});
