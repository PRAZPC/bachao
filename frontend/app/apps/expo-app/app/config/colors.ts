// Legacy palette (light-first, two older sets merged). New screens use config/theme.ts;
// screens move over one by one, then this file can go.
export const Colors = {
  // Primary & Base Colors
  primary: '#141414',
  white: '#FFFFFF',
  black: '#000000',

  // Background Colors
  backgroundLight: '#F2F2F7', // From Set 1
  backgroundLightAlt: '#FFFFFF', // From Set 2
  backgroundDark: '#000000', // From Set 1
  backgroundDarkAlt: '#191919', // From Set 2

  // Surface Colors
  surfaceLight: '#FFFFFF', // From Set 1
  surfaceLightAlt: '#F7F7F7', // From Set 2
  surfaceDark: '#1C1C1E', // From Set 1
  surfaceDarkAlt: '#262626', // From Set 2

  // Accent Colors
  accentRed: '#FF3B30', // From Set 1
  accentRedAlt: '#FF4D4D', // From Set 2
  accentRedDark: '#D70015',
  accentBlue: '#3B82F6',
  accentOrange: '#F97316',
  accentPurple: '#8B5CF6',
  accentEmerald: '#10B981',

  // Text Colors
  textPrimary: '#141414',
  textSecondary: '#4B5563', // From Set 1
  textSecondaryAlt: '#6B7280', // From Set 2
  textTertiary: '#6B7280', // From Set 1
  textTertiaryAlt: '#9CA3AF', // From Set 2
  textLight: '#FFFFFF',

  // Border Colors
  borderLight: '#E5E5E5', // From Set 1
  borderLightAlt: '#E5E7EB', // From Set 2
  borderDark: '#374151',

  // Status Colors (from Set 2)
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',

  // Emergency Type Colors (Merged Nested Objects)
  medical: {
    light: '#FEF2F2',
    dark: '#7F1D1D', // Set 1
    darkAlt: '#450A0A', // Set 2
    icon: '#FF3B30', // Set 1
    iconAlt: '#DC2626', // Set 2
    hover: '#FF3B30',
  },
  police: {
    light: '#EFF6FF',
    dark: '#1E3A8A',
    icon: '#3B82F6', // Set 1
    iconAlt: '#2563EB', // Set 2
    hover: '#3B82F6',
  },
  fire: {
    light: '#FFF7ED', // Set 1
    lightAlt: '#FFEDD5', // Set 2
    dark: '#7C2D12',
    icon: '#F97316', // Set 1
    iconAlt: '#EA580C', // Set 2
    hover: '#F97316',
  },
  guardian: {
    // Set 1 exclusive
    light: '#F5F3FF',
    dark: '#4C1D95',
    icon: '#8B5CF6',
    hover: '#8B5CF6',
  },
  personal: {
    // Set 2 exclusive
    light: '#F5F3FF',
    dark: '#4C1D95',
    icon: '#7C3AED',
  },
  disaster: {
    // Set 1 exclusive
    light: '#FEF3C7',
    dark: '#78350F',
    icon: '#D97706',
    hover: '#D97706',
  },
  safety: {
    // Set 1 exclusive
    light: '#FCE7F3',
    dark: '#831843',
    icon: '#EC4899',
    hover: '#EC4899',
  },
  operator: {
    // Set 2 exclusive
    light: '#ECFDF5',
    dark: '#064E3B',
    icon: '#059669',
  },

  // Neutral Palette (Set 1)
  neutral: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#E5E5E5',
    300: '#D4D4D4',
    400: '#A3A3A3',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },

  // iOS System Palette (Set 1)
  ios: {
    systemRed: '#FF3B30',
    systemOrange: '#FF9500',
    systemYellow: '#FFCC00',
    systemGreen: '#34C759',
    systemTeal: '#5AC8FA',
    systemBlue: '#007AFF',
    systemIndigo: '#5856D6',
    systemPurple: '#AF52DE',
    systemPink: '#FF2D55',
    systemGray6: '#F2F2F7',
    systemGray5: '#E5E5EA',
    systemGray4: '#D1D1D6',
    systemGray3: '#C7C7CC',
    systemGray2: '#AEAEB2',
    systemGray: '#8E8E93',
  },
} as const;

export type AppColors = typeof Colors;
