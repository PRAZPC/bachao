import { entryColors, entryFonts } from './entryTheme';

export const authColors = {
  ...entryColors,
  dark: '#0A0A0B',
  darkField: '#1B1B1D',
  darkMuted: '#8A8A90',
  darkLine: 'rgba(255,255,255,0.06)',
  darkFocus: 'rgba(255,255,255,0.3)',
  error: '#B02A12',
} as const;

export const authFonts = {
  ...entryFonts,
  brand: 'BricolageGrotesque_AuthBrand',
  signInTitle: 'BricolageGrotesque_SignInTitle',
  verifyTitle: 'BricolageGrotesque_VerifyTitle',
  verifyHeader: 'BricolageGrotesque_VerifyHeader',
  digits: 'BricolageGrotesque_VerificationDigits',
} as const;
