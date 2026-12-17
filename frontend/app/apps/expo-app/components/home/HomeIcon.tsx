import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { authColors } from '../../app/config/authTheme';

const paths = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  profile: 'M4 21c1-4 4-6 8-6s7 2 8 6',
  activity: 'M12 7v5l3 2',
  alerts: 'M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20h4',
  recenter: 'M12 2v4M12 18v4M2 12h4M18 12h4',
  pin: 'M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z',
  search: 'M15.5 15.5l4 4',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 6l6 6-6 6',
  directions: 'M3 11l18-8-8 18-2-8z',
  call: 'M6 3h4l2 5-3 2a13 13 0 005 5l2-3 5 2v4c0 2-1 3-3 3C10 20 4 14 3 6 3 4 4 3 6 3Z',
  signal: 'M2 8a16 16 0 0120 0M5 12a11 11 0 0114 0m-9 4a4 4 0 014 0m-2 4h.01',
  safe: 'M5 12l4 4L19 6',
  warning: 'M12 3 2 20h20L12 3zM12 10v4M12 17v.5',
} as const;

export type HomeIconName = keyof typeof paths | 'services';

export function HomeIcon({ name, size = 18, color = authColors.ink }: {
  name: HomeIconName; size?: number; color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round">
      {name === 'services' ? [3, 14].flatMap(x => [3, 14].map(y => (
        <Rect key={x + '-' + y} x={x} y={y} width={7} height={7} rx={2} />
      ))) : <Path d={paths[name]} />}
      {name === 'profile' && <Circle cx={12} cy={8} r={4} />}
      {name === 'activity' && <Circle cx={12} cy={12} r={9} />}
      {name === 'recenter' && <Circle cx={12} cy={12} r={3} />}
      {name === 'pin' && <Circle cx={12} cy={10} r={2.5} />}
      {name === 'search' && <Circle cx={10.5} cy={10.5} r={6.5} />}
    </Svg>
  );
}
