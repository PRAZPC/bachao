import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, FeGaussianBlur, Filter, Path } from 'react-native-svg';

function wavePath(width: number, phase: number) {
  const stride = width / 8;
  const angle = Math.PI / 4;
  const heightAt = (u: number) => 30 + 8 * Math.sin(u);
  const tangentAt = (u: number) => (8 * angle / 3) * Math.cos(u);
  let path = `M0 0V${heightAt(phase)}`;
  for (let point = 0; point < 8; point++) {
    const from = phase + point * angle;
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
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!active || reduced) return;
    let frame: number;
    let lastTime = 0;
    function animate(time: number) {
      if (time - lastTime >= 30) {
        lastTime = time;
        setPhase(time * 0.0006);
      }
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [active, reduced]);

  const path = wavePath(width, reduced ? 0 : phase);

  return (
    <Svg width={width} height={70} style={styles.wave} pointerEvents="none">
      <Defs>
        <Filter id="sign-in-wave-glow" x="-25%" y="-35%" width="150%" height="180%">
          <FeGaussianBlur stdDeviation={8} />
        </Filter>
      </Defs>
      <Path d={path} transform="translate(0 4)" fill="white" opacity={0.28} filter="url(#sign-in-wave-glow)" />
      <Path d={path} fill="white" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wave: { position: 'absolute', top: 249, left: 0 },
});
