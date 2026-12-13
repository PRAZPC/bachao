import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors, authFonts } from '../../../app/config/authTheme';
import { AuthReveal } from '../AuthReveal';
import { profileBlankStyles, profileColors, ProfileUnderline } from './ProfileSentence';

export const profileRoles = ['Citizen', 'Guardian', 'Volunteer'] as const;
export const profileBloodGroups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const;
export type ProfileRole = typeof profileRoles[number];
export type ProfileBloodGroup = typeof profileBloodGroups[number];

export function ProfileChoiceBlank({ label, value, active, disabled, reduced, onPress }: {
  label: string; value: string; active: boolean; disabled: boolean; reduced: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label + ': ' + (value || 'optional')}
      accessibilityState={{ expanded: active, disabled }} disabled={disabled} onPress={onPress}>
      <View style={[profileBlankStyles.blank, styles.blank, (!value || active) && profileBlankStyles.highlighted, !value && styles.emptyBlank]}>
        <Text style={[profileBlankStyles.font, !value && styles.placeholder]}>
          {value ? value.replace('-', '\u2212') : 'optional'}
        </Text>
        <ProfileUnderline active={active} filled={!!value} error={false} reduced={reduced} />
      </View>
    </Pressable>
  );
}

export function ProfileChoices<T extends string>({ values, selected, open, disabled, reduced, columns, onSelect, hint }: {
  values: readonly T[]; selected: string; open: boolean; disabled: boolean; reduced: boolean;
  columns: 3 | 4; onSelect: (value: T) => void; hint?: string;
}) {
  if (!open) return null;
  const rows = columns === 4 ? [values.slice(0, 4), values.slice(4)] : [values];
  return (
    <View style={styles.picker}>
      {rows.map((row, rowIndex) => (
        <View key={row[0]} style={styles.row}>
          {row.map((value, index) => (
            <AuthReveal key={value} active reduced={reduced} delay={(rowIndex * columns + index) * 30}
              duration={400} style={styles.choice}>
              <Pressable accessibilityRole="button" accessibilityLabel={value}
                accessibilityState={{ selected: selected === value, disabled }} disabled={disabled}
                onPress={() => onSelect(value)}>
                {({ pressed }) => (
                  <Animated.View style={[
                    styles.chip, selected === value && styles.selected,
                    pressed && !reduced && styles.pressed,
                  ]}>
                    <Text style={[styles.label, selected === value && styles.selectedLabel]}>{value.replace('-', '\u2212')}</Text>
                  </Animated.View>
                )}
              </Pressable>
            </AuthReveal>
          ))}
        </View>
      ))}
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  blank: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  emptyBlank: { minWidth: 129, alignItems: 'flex-start' },
  placeholder: { color: profileColors.placeholder, fontFamily: authFonts.semibold },
  picker: { paddingTop: 12, paddingBottom: 4, paddingHorizontal: 2, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1 },
  chip: {
    height: 44, borderRadius: 14, backgroundColor: authColors.white,
    alignItems: 'center', justifyContent: 'center', elevation: 2,
    shadowColor: authColors.ink, shadowOpacity: 0.09, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  selected: { backgroundColor: authColors.ink },
  pressed: { transform: [{ scale: 0.92 }] },
  label: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14 },
  selectedLabel: { color: authColors.white },
  hint: { color: profileColors.focused, fontFamily: authFonts.semibold, fontSize: 13, lineHeight: 18.85, marginTop: 6 },
});
