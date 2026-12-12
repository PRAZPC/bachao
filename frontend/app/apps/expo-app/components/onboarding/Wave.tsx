import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { entryColors } from '../../app/config/entryTheme';
import { paperWavePath } from './splashMotion';

export function Wave({
  width,
  height,
  rise,
  drift,
  color = entryColors.paper,
}: {
  width: number;
  height: number;
  rise: Animated.Value;
  drift: Animated.Value;
  color?: string;
}) {
  const [vertical, setVertical] = useState(0);
  const [horizontal, setHorizontal] = useState(0);

  useEffect(() => {
    const riseListener = rise.addListener(({ value }) => setVertical(value));
    const driftListener = drift.addListener(({ value }) => setHorizontal(value));
    return () => {
      rise.removeListener(riseListener);
      drift.removeListener(driftListener);
    };
  }, [drift, rise]);

  const high = Math.max(height, 900);
  const y = high + (-60 - high) * vertical;
  const wave = paperWavePath(width, height, -195 * horizontal, y);

  return (
    <Svg width={width} height={Math.ceil(height) + 1} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path fill={color} d={wave} />
    </Svg>
  );
}
