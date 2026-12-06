import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors, fonts } from '../../app/config/theme';
import { stepLineColor } from './variants';
import type { StepState } from './variants';

export type StepItem = { title: string; subtitle?: string; state: StepState };

export function Stepper({ items }: { items: StepItem[] }) {
  return (
    <View>
      {items.map((it, i) => {
        const last = i === items.length - 1;
        return (
          <View key={`${i}-${it.title}`} style={[styles.item, !last && styles.itemGap]}>
            {!last ? <View style={[styles.line, { backgroundColor: stepLineColor(it.state) }]} /> : null}
            <View style={[styles.dot, it.state === 'done' && styles.dotDone, it.state === 'current' && styles.dotCurrent]}>
              {it.state === 'done' ? <Check size={12} color={colors.bg} strokeWidth={2.5} /> : null}
              {it.state === 'current' ? <View style={styles.dotInner} /> : null}
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, it.state === 'todo' && { color: colors.text3 }]}>{it.title}</Text>
              {it.subtitle ? <Text style={styles.subtitle}>{it.subtitle}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 12, position: 'relative' },
  itemGap: { paddingBottom: 16 },
  line: { position: 'absolute', left: 9, top: 22, bottom: 2, width: 2 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.strong,
    backgroundColor: colors.surface1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.ok, borderColor: colors.ok },
  dotCurrent: { borderColor: colors.text },
  dotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.text },
  text: { flex: 1 },
  title: { color: colors.text, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  subtitle: { color: colors.text2, fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
});
