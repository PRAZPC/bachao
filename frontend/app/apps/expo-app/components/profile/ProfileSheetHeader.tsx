import { Pressable, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';

export function ProfileSheetHeader({ title, back, disabled, onPress, compactBack = false }: {
  title: string;
  back: boolean;
  disabled?: boolean;
  compactBack?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={[styles.header, compactBack && styles.compactHeader]}>
      {back && <Pressable accessibilityRole="button" accessibilityLabel="Back"
        disabled={disabled} onPress={onPress} style={compactBack ? styles.compactTarget : styles.button}>
        {compactBack ? <View style={styles.compactCircle}><HomeIcon name="back" size={16} /></View> :
          <HomeIcon name="back" />}
      </Pressable>}
      <Text accessibilityRole="header" style={[styles.title, compactBack && styles.compactTitle]}>{title}</Text>
      {!back && <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`}
        disabled={disabled} onPress={onPress} style={styles.button}>
        <X size={20} color={authColors.ink} />
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  compactHeader: { gap: 5 },
  compactTarget: { minWidth: 45, minHeight: 48, justifyContent: 'center' },
  compactCircle: { height: 38, width: 38, borderRadius: 19, backgroundColor: authColors.white,
    justifyContent: 'center', alignItems: 'center' },
  compactTitle: { fontSize: 24 },
  button: {
    width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flex: 1, fontFamily: authFonts.heading, color: authColors.ink, fontSize: 22, includeFontPadding: false },
});
