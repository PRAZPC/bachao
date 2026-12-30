import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, FeGaussianBlur, Filter, Path } from 'react-native-svg';

function wavePath(width: number) {
  const stride = width / 8;
  const angle = Math.PI / 4;
  const heightAt = (u: number) => 30 + 8 * Math.sin(u);
  const tangentAt = (u: number) => (8 * angle / 3) * Math.cos(u);
  let path = `M0 0V${heightAt(0)}`;
  for (let point = 0; point < 16; point++) {
    const from = point * angle;
    const to = from + angle;
    const x = point * stride;
    path += `C${x + stride / 3} ${heightAt(from) + tangentAt(from)} ${x + stride * 2 / 3} ${heightAt(to) - tangentAt(to)} ${x + stride} ${heightAt(to)}`;
  }
  return `${path}V0Z`;
}

export function SignInWave({ width, active, reduced }: {
  width: number;
  active: boolean;
  reduced: boolean;
}) {
  const offset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    offset.setValue(0);
    if (!active || reduced) return;
    // Move two continuous periods by one wavelength instead of rebuilding the SVG every frame.
    const loop = Animated.loop(Animated.timing(offset, {
      toValue: 1, duration: Math.round(2 * Math.PI / 0.0006),
      easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    }));
    loop.start();
    return () => loop.stop();
  }, [active, offset, reduced]);

  const path = wavePath(width);
  const translateX = offset.interpolate({ inputRange: [0, 1], outputRange: [0, -width] });
  return (
    <View style={styles.wave} pointerEvents="none">
      <Animated.View style={{ width: width * 2, transform: [{ translateX }] }}>
        <Svg width={width * 2} height={70}>
          <Defs>
            <Filter id="sign-in-wave-glow" x="-25%" y="-35%" width="150%" height="180%">
              <FeGaussianBlur stdDeviation={8} />
            </Filter>
          </Defs>
          <Path d={path} transform="translate(0 4)" fill="white" opacity={0.28} filter="url(#sign-in-wave-glow)" />
          <Path d={path} fill="white" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { position: 'absolute', bottom: -69, left: 0, right: 0, height: 70, overflow: 'hidden' },
});
