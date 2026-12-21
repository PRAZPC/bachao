import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authColors, authFonts } from '../../app/config/authTheme';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { HomeGlass } from '../home/HomeGlass';
import { RoleStatusAction } from '../profile/RoleStatusSheet';
import { firstAid } from './serviceDirectory';

export type FirstAidTopic = typeof firstAid[number]['title'];

export function FirstAidSheet({ topic, reduced, onClose, onCall }: {
  topic: FirstAidTopic; reduced: boolean; onClose: () => void; onCall: () => void;
}) {
  const [selected, setSelected] = useState(topic);
  const { bottom } = useSafeAreaInsets();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);

  return <Modal transparent visible animationType="none" onRequestClose={dismiss}>
    <GestureHandlerRootView style={[styles.frame, { paddingBottom: Math.max(bottom, 10) }]}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
      <Animated.View pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal
        style={[styles.anchor, slide]} entering={reduced ? undefined : sheetEnter}>
        <HomeGlass sheet style={styles.sheet}>
          <DismissGrip gesture={gesture} label="Close first aid" onPress={dismiss} />
          <ScrollView contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.heading}>First aid</Text>
            <View style={styles.topics}>
              {firstAid.map(({ title }) => <Pressable accessibilityRole="tab" key={title}
                accessibilityState={{ selected: title === selected }} onPress={() => setSelected(title)}
                style={[styles.tab, title === selected && styles.selected]}>
                <Text style={[styles.label, title === selected && styles.selectedLabel]}>{title}</Text>
              </Pressable>)}
            </View>
            <View style={styles.notice} accessibilityLiveRegion="polite">
              <Text accessibilityRole="header" style={styles.label}>{selected}</Text>
              <Text style={styles.copy}>This guide is awaiting medical review.</Text>
            </View>
            <RoleStatusAction label="Back to Services" onPress={dismiss} />
            <RoleStatusAction label="Call ambulance 102" variant="secondary" onPress={onCall} />
          </ScrollView>
        </HomeGlass>
      </Animated.View>
    </GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#00000059' },
  anchor: { width: '100%', maxWidth: 520, maxHeight: '86%' },
  sheet: { borderRadius: 32, paddingHorizontal: 14, paddingBottom: 12 },
  content: { gap: 10 },
  heading: { fontFamily: authFonts.heading, fontSize: 22, color: authColors.ink },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { minHeight: 46, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 24, backgroundColor: '#FFFFFFD9' },
  selected: { backgroundColor: '#F9D8CA' },
  label: { fontFamily: authFonts.semibold, fontSize: 14, color: authColors.ink },
  selectedLabel: { color: '#822C1C' },
  notice: { padding: 12, gap: 4, borderRadius: 20, borderWidth: 1, borderColor: authColors.line, backgroundColor: '#FFFFFFCC' },
  copy: { fontFamily: authFonts.body, color: authColors.muted, fontSize: 14 },
});
