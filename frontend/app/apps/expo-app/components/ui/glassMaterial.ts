const highlight = 'inset 0 1.5px 0 #fff';
const glassShadow = '0 10px 30px rgba(30,30,50,.10)';

type Material = {
  blur: number;
  saturation: number;
  brightness: number;
  fill: number;
  angle?: number;
  stops?: readonly (readonly [position: number, opacity: number])[];
  bottomHighlight?: boolean;
  androidBlur?: boolean;
  shadow: string;
};

export const glassMaterials = {
  control: {
    blur: 30, saturation: 210, brightness: 1.04, fill: .22, angle: 135,
    stops: [[0, .6], [.45, .1], [1, .34]], bottomHighlight: true, shadow: glassShadow,
  },
  scrollNavigation: {
    blur: 30, saturation: 210, brightness: 1.04, fill: .22, angle: 135,
    stops: [[0, .6], [.45, .1], [1, .34]], bottomHighlight: true, androidBlur: true, shadow: glassShadow,
  },
  sheet: {
    blur: 30, saturation: 210, brightness: 1.04, fill: .30, angle: 160,
    stops: [[0, .70], [1, .35]], bottomHighlight: true, shadow: glassShadow,
  },
  panel: {
    blur: 30, saturation: 210, brightness: 1.04, fill: .68, bottomHighlight: true, shadow: glassShadow,
  },
  card: {
    blur: 26, saturation: 190, brightness: 1, fill: .56, shadow: '0 10px 30px rgba(30,30,50,.09)',
  },
  profileScrim: { blur: 8, saturation: 100, brightness: 1, fill: 0, androidBlur: true, shadow: 'none' },
  profileSheet: { blur: 30, saturation: 190, brightness: 1, fill: .86, shadow: 'none' },
  badge: {
    blur: 22, saturation: 190, brightness: 1.08, fill: 0, angle: 135, stops: [[0, .82], [1, .58]],
    androidBlur: true, shadow: '0 12px 30px rgba(0,0,0,.2)',
  },
} satisfies Record<string, Material>;

export const glassCardTints = {
  white: 'rgba(255,255,255,.68)',
  lavender: 'rgba(230,228,250,.62)',
  mint: 'rgba(214,240,230,.62)',
  sand: 'rgba(250,236,208,.64)',
  peach: 'rgba(250,226,213,.86)',
};
export type GlassCardTint = keyof typeof glassCardTints;

// Native map glass is composited separately inside the map WebView.
export const mapGlassTint = {
  fill: .10,
  gradientOpacity: .58,
};

export type GlassVariant = keyof typeof glassMaterials;
export const white = (opacity: number) => `rgba(255,255,255,${opacity})`;
export function getGlassMaterial(variant: GlassVariant): Material {
  return glassMaterials[variant];
}

export function getGlassCss(variant: GlassVariant, tone?: GlassCardTint) {
  const { blur, saturation, brightness, fill, angle, stops, bottomHighlight, shadow } = getGlassMaterial(variant);
  const backdropFilter = `blur(${blur}px) saturate(${saturation}%)` + (brightness === 1 ? '' : ` brightness(${brightness})`);
  const backgroundImage = stops && `linear-gradient(${angle}deg, ${stops
    .map(([position, opacity]) => white(opacity) + (position === 0 || position === 1 ? '' : ` ${position * 100}%`)).join(', ')})`;
  const inset = [highlight, bottomHighlight && 'inset 0 -1px 0 rgba(255,255,255,.4)'].filter(Boolean).join(', ');
  return {
    backdropFilter, WebkitBackdropFilter: backdropFilter,
    backgroundColor: tone ? glassCardTints[tone] : white(fill), backgroundImage,
    boxShadow: shadow === 'none' ? undefined : inset + ', ' + shadow,
  };
}
