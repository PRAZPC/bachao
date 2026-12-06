// Design tokens for the Bachao dark UI. Pure data: no React or React Native imports.
// Source: the Bachao screen prototype. New screens take colours, radius, type,
// spacing and stacking order from here. The older `Colors` palette in colors.ts
// stays until every screen has moved over.

export const colors = {
  // surfaces
  bg: '#000000',
  surface1: '#111113',
  surface2: '#1C1C1E',
  strong: '#3A3A3A',
  scrim: 'rgba(0,0,0,0.64)',
  pressed: 'rgba(255,255,255,0.08)',
  borderSubtle: 'rgba(255,255,255,0.08)',
  border: 'rgba(255,255,255,0.16)',
  // text
  text: '#FFFFFF',
  text2: '#BCBBC0',
  text3: '#8E8E93',
  text4: '#636366',
  // accent
  beacon: '#D92D20',
  beaconPressed: '#B42318',
  beaconText: '#FF453A',
  // state
  ok: '#30D158',
  warn: '#FFD60A',
  info: '#64D2FF',
  neutral: '#8E8E93',
} as const;

// Soft tinted backgrounds for status chips: background plus matching text colour.
export const stateTint = {
  ok: { bg: 'rgba(48,209,88,0.14)', fg: '#30D158' },
  warn: { bg: 'rgba(255,214,10,0.14)', fg: '#FFD60A' },
  danger: { bg: 'rgba(255,69,58,0.14)', fg: '#FF453A' },
  info: { bg: 'rgba(100,210,255,0.14)', fg: '#64D2FF' },
  neutral: { bg: 'rgba(142,142,147,0.14)', fg: '#BCBBC0' },
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  full: 999,
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

// Names must match the keys loaded in config/fonts.ts.
export const fonts = {
  regular: 'PublicSans_400Regular',
  medium: 'PublicSans_500Medium',
  semibold: 'PublicSans_600SemiBold',
  bold: 'PublicSans_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 44, letterSpacing: -1.6 },
  number: { fontFamily: fonts.semibold, fontSize: 44, lineHeight: 48, letterSpacing: -0.9 },
  titleLarge: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 28, letterSpacing: -0.5 },
  title: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.4 },
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, letterSpacing: 0 },
  overline: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.66,
    textTransform: 'uppercase' as const,
  },
} as const;

// Stacking order. Do not invent new levels.
export const zIndex = {
  map: 0,
  pin: 5,
  content: 10,
  float: 20,
  sheet: 30,
  card: 40,
  tab: 50,
  banner: 60,
  toast: 70,
  modal: 80,
  status: 90,
} as const;

export const motion = {
  fast: 100,
  base: 160,
  enter: 240,
} as const;

export const theme = { colors, stateTint, radius, spacing, fonts, typography, zIndex, motion } as const;
export type Theme = typeof theme;
export default theme;
