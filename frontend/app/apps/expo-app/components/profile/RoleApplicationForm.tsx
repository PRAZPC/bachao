import { type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DismissGrip, sheetEnter, useSheetDismiss } from '../SheetMotion';
import { StatusBar } from 'expo-status-bar';
import { Check, ChevronDown, X } from 'lucide-react-native';

import { authColors, authFonts } from '../../app/config/authTheme';
import { HomeIcon } from '../home/HomeIcon';
import { Card } from '../ui';
import { RoleStatusAction } from './RoleStatusSheet';

export const roleFormColors = {
  text: authColors.ink,
  text2: '#49494F',
  text3: authColors.muted,
  surface1: authColors.white,
  surface2: authColors.soft,
  border: authColors.line,
  borderSubtle: authColors.line,
  pressed: authColors.soft,
  beaconText: authColors.error,
  ok: authColors.teal,
  info: '#315B62',
  strong: '#D4D0C9',
};

export const roleFormType = {
  headline: { fontFamily: authFonts.heading, fontSize: 17, lineHeight: 23 },
  label: { fontFamily: authFonts.bold, fontSize: 14, lineHeight: 20 },
  body: { fontFamily: authFonts.body, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: authFonts.body, fontSize: 13, lineHeight: 19 },
};

type FormProps = {
  title: string;
  description: ReactNode;
  onBack?: () => void;
  showRegistrationStep: boolean;
  children: ReactNode;
  overlays?: ReactNode;
  error: string;
  submit: { label: string; valid: boolean; busy: boolean; onPress: () => void };
};

export function RoleApplicationForm({ title, description, onBack, showRegistrationStep, children, overlays, error, submit }: FormProps) {
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.toolbar}>
          {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.iconButton}>
            <HomeIcon name="back" size={21} />
          </Pressable>}
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={styles.fill}
          contentContainerStyle={styles.content}>
          {showRegistrationStep && <Text style={styles.step}>Step 3 of 3</Text>}
          <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
          {children}
        </ScrollView>
        <View style={styles.footer}>
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          <RoleStatusAction label={submit.busy ? 'Sending…' : submit.label} disabled={!submit.valid || submit.busy}
            onPress={submit.onPress} />
        </View>
      </KeyboardAvoidingView>
      {overlays}
    </SafeAreaView>
  );
}

export function RoleApplicationCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Card style={[styles.card, style]}>{children}</Card>;
}

export function RoleApplicationSelect({ label, value, placeholder, onPress }: {
  label: string; value: string; placeholder: string; onPress: () => void;
}) {
  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'not selected'}`}
        onPress={onPress} android_ripple={{ color: authColors.line }} style={styles.select}>
        <Text style={[styles.selectCopy, !value && styles.placeholder]}>{value || placeholder}</Text>
        <ChevronDown size={19} color={authColors.muted} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

export function RoleApplicationChoices({ title, options, value, onSelect, onClose }: {
  title: string; options: string[]; value?: string; onSelect: (option: string) => void; onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const { gesture, slide, dismiss, closing } = useSheetDismiss(onClose, reduced, true, true);
  return (
    <Modal visible transparent animationType="none" onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.modal}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View style={[styles.choiceSheet, slide]} entering={reduced ? undefined : sheetEnter} pointerEvents={closing ? 'none' : 'auto'} accessibilityViewIsModal>
          <DismissGrip gesture={gesture} label="Dismiss options" onPress={dismiss} />
          <SafeAreaView edges={['bottom']} style={styles.choices}>
          <View style={styles.choiceHeader}>
            <Text accessibilityRole="header" style={styles.choiceTitle}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close options" onPress={dismiss} style={styles.iconButton}>
              <X size={20} color={authColors.ink} />
            </Pressable>
          </View>
          <FlatList data={options} keyExtractor={option => option} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }}
                onPress={() => onSelect(item)} style={[styles.option, item === value && styles.selectedOption]}>
                <Text style={styles.selectCopy}>{item}</Text>
                {item === value && <Check size={19} color={authColors.teal} />}
              </Pressable>
            )}
          />
          </SafeAreaView>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  fill: { flex: 1 },
  toolbar: { width: '100%', maxWidth: 560, minHeight: 56, paddingHorizontal: 20, alignSelf: 'center', justifyContent: 'center' },
  iconButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: authColors.line,
    backgroundColor: authColors.white, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 },
  step: { ...roleFormType.caption, color: authColors.muted, marginBottom: 6 },
  heading: { fontFamily: authFonts.heading, fontSize: 34, lineHeight: 40, letterSpacing: -0.8, color: authColors.ink },
  description: { ...roleFormType.body, color: roleFormColors.text2, marginTop: 8 },
  card: { backgroundColor: authColors.white, borderColor: authColors.line, borderRadius: 22 },
  footer: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: authColors.paper,
    borderTopWidth: 1, borderColor: authColors.line, paddingHorizontal: 20, paddingVertical: 10, gap: 8 },
  error: { ...roleFormType.body, color: authColors.error },
  fieldLabel: { ...roleFormType.label, color: roleFormColors.text2, marginBottom: 6 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 14,
    borderWidth: 1, borderColor: authColors.line, borderRadius: 16, backgroundColor: authColors.paper, overflow: 'hidden' },
  selectCopy: { ...roleFormType.body, flex: 1, color: authColors.ink },
  placeholder: { color: authColors.muted },
  modal: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 10, backgroundColor: '#11111359' },
  choiceSheet: { width: '100%', maxWidth: 520, maxHeight: '76%', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 16, backgroundColor: authColors.paper },
  choices: { flexShrink: 1 },
  choiceHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  choiceTitle: { flex: 1, ...roleFormType.headline, color: authColors.ink },
  option: { minHeight: 52, flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12,
    borderBottomWidth: 1, borderColor: authColors.line },
  selectedOption: { backgroundColor: '#E4F5F1', borderRadius: 14 },
});
