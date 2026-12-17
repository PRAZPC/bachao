import { StyleSheet, Text, View } from 'react-native';
import { authColors, authFonts } from '../../app/config/authTheme';

type Stage = 'unsent' | 'waiting' | 'reported-sent' | 'delivered';

export function SmsDeliverySteps({ stage, reportedByUser }: { stage: Stage; reportedByUser?: boolean }) {
  const current = stage === 'waiting' ? 1 : stage === 'reported-sent' ? 2 : -1;
  const done = stage === 'delivered' ? 3 : stage === 'reported-sent' ? 2 : 1;
  const labels = [
    'Draft prepared on this phone',
    stage === 'delivered' && !reportedByUser ? 'SMS sent' : 'You say you sent it',
    'Gateway confirmed delivery',
  ];
  return (
    <View style={styles.list}>
      {labels.map((label, index) => (
        <View key={label} accessible accessibilityLabel={label + (index < done ? ', complete' : index === current ? ', waiting' : ', pending')}
          style={styles.step}>
          <View style={[styles.dot, index < done && styles.done, index === current && styles.current]} />
          <Text style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { marginBottom: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 2 },
  label: { fontFamily: authFonts.semibold, color: authColors.ink, fontSize: 13.5 },
  dot: { height: 20, width: 20, borderRadius: 10, backgroundColor: '#1111131F' },
  current: { backgroundColor: '#E7A11A' },
  done: { backgroundColor: '#2FA783' },
});
