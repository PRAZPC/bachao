// Pure style decisions for the shared components. No React imports, so they can be tested alone.
import { colors, stateTint } from '../../app/config/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';
export type StepState = 'done' | 'current' | 'todo';

export function buttonColors(variant: ButtonVariant): { bg: string; fg: string; border: string } {
  switch (variant) {
    case 'primary':
      return { bg: colors.text, fg: colors.bg, border: 'transparent' };
    case 'secondary':
      return { bg: colors.strong, fg: colors.text, border: 'transparent' };
    case 'outline':
      return { bg: 'transparent', fg: colors.text, border: colors.border };
    case 'ghost':
      return { bg: 'transparent', fg: colors.text2, border: 'transparent' };
    case 'danger':
      return { bg: colors.beacon, fg: colors.text, border: 'transparent' };
  }
}

export function toneColors(tone: Tone): { bg: string; fg: string } {
  return stateTint[tone];
}

export function chipColors(selected: boolean): { bg: string; fg: string; border: string } {
  return selected
    ? { bg: colors.strong, fg: colors.text, border: 'rgba(255,255,255,0.7)' }
    : { bg: colors.surface2, fg: colors.text2, border: colors.borderSubtle };
}

// Colour of the line that runs down from a step to the next one.
export function stepLineColor(state: StepState): string {
  return state === 'done' ? colors.ok : colors.strong;
}
