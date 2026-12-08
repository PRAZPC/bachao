import { Platform, StyleSheet } from 'react-native';
import { colors, fonts, spacing, typography } from '../app/config/theme';

export const smsStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { gap: spacing.lg, padding: spacing.lg },
  summary: { alignItems: 'flex-start', gap: spacing.sm },
  title: { ...typography.titleLarge, color: colors.text },
  body: { ...typography.body, color: colors.text2 },
  packet: { gap: spacing.sm },
  value: { ...typography.body, fontFamily: fonts.semibold, color: colors.text },
  message: {
    ...typography.body,
    color: colors.text,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  actions: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface1,
  },
});
