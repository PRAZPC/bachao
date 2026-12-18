import Animated, { useReducedMotion } from 'react-native-reanimated';
import { sheetEnter } from '../../../components/SheetMotion';
import React, { useState } from 'react';
import { useRegistrationField } from '../../hooks/useRegistrationField';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BadgeCheck, Check, ChevronDown, Contact, HeartPulse, Smartphone, X } from 'lucide-react-native';
import { Button, Card, Field, IconButton, ProgressBars } from '../../../components/ui';
import { colors, fonts, radius, typography } from '../../config/theme';
import RegistrationDraft from '../../services/registrationDraft';
import { ageFromRange } from '../../services/ageRange';

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const ageRanges = ['Under 18', '18 - 24', '25 - 34', '35 - 44', '45 - 64', '65+'];

function SelectBox({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <View style={styles.flex}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'not selected'}`}
        onPress={onPress}
        style={styles.select}
      >
        <Text style={[styles.selectText, !value && styles.selectPlaceholder]}>{value || 'Select'}</Text>
        <ChevronDown size={16} color={colors.text3} strokeWidth={1.75} />
      </Pressable>
    </View>
  );
}

const CivilianProfileScreen = () => {
  const router = useRouter();
  const reduced = useReducedMotion();

  const [formData, setFormData] = useRegistrationField('civilian.formData', {
    fullName: '',
    email: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    bloodGroup: '',
    ageRange: '',
    medicalNotes: '',
  });

  const submitInFlight = React.useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [currentDropdown, setCurrentDropdown] = useState<'bloodGroup' | 'ageRange' | null>(null);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const showDropdown = (type: 'bloodGroup' | 'ageRange') => {
    setCurrentDropdown(type);
    setDropdownVisible(true);
  };

  const closeDropdown = () => setDropdownVisible(false);

  const selectOption = (value: string) => {
    if (currentDropdown) {
      handleInputChange(currentDropdown, value);
    }
    setDropdownVisible(false);
    setCurrentDropdown(null);
  };

  const getDropdownOptions = () => {
    if (currentDropdown === 'bloodGroup') return bloodGroups;
    if (currentDropdown === 'ageRange') return ageRanges;
    return [];
  };

  const getDropdownTitle = () => {
    if (currentDropdown === 'bloodGroup') return 'Select Blood Group';
    if (currentDropdown === 'ageRange') return 'Select Age Range';
    return 'Select';
  };

  const isFormValid = () => {
    return formData.fullName && formData.email && formData.emergencyContactName && formData.emergencyContactPhone;
  };

  const handleSubmit = async () => {
    if (submitInFlight.current) return;
    if (!isFormValid()) {
      alert('Please fill in your name, email and emergency contact.');
      return;
    }
    submitInFlight.current = true;
    setSubmitting(true);
    try {
      await RegistrationDraft.submit({
        name: formData.fullName,
        age: ageFromRange(formData.ageRange),
        email: formData.email,
        emergencyContactName: formData.emergencyContactName,
        emergencyContactPhone: formData.emergencyContactPhone,
        bloodGroup: formData.bloodGroup,
      });
      router.replace('/(online)/home');
    } catch (error: any) {
      console.error('Registration failed:', error?.message);
      alert(error?.message || 'Registration failed. Please try again.');
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <ProgressBars step={3} />

            <Text style={styles.title}>Civilian Profile</Text>
            <Text style={styles.subtitle}>
              These details help responders assist you faster. You can <Text style={styles.highlight}>edit this later</Text> in
              settings.
            </Text>

            <Text style={styles.sectionLabel}>Verified Phone</Text>
            <Card style={styles.phoneCard}>
              <Smartphone size={20} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.phoneText}>+977 9841 ••••••</Text>
              <BadgeCheck size={20} color={colors.ok} strokeWidth={1.75} />
            </Card>

            <View style={styles.fields}>
              <Field label="Full Name *" accessibilityLabel="Full Name" placeholder="e.g. Aarav Mishra" value={formData.fullName} onChangeText={(text) => handleInputChange('fullName', text)} />
              <Field
                label="Email Address *"
                accessibilityLabel="Email Address"
                placeholder="name@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={formData.email}
                onChangeText={(text) => handleInputChange('email', text)}
              />
            </View>

            <View style={styles.sectionHeader}>
              <Contact size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>Emergency Contact</Text>
            </View>
            <Card style={styles.fields}>
              <Field
                label="Contact Name *"
                accessibilityLabel="Contact Name"
                placeholder="Family member or friend"
                value={formData.emergencyContactName}
                onChangeText={(text) => handleInputChange('emergencyContactName', text)}
              />
              <Field
                label="Phone Number *"
                accessibilityLabel="Phone Number"
                placeholder="+977"
                keyboardType="phone-pad"
                value={formData.emergencyContactPhone}
                onChangeText={(text) => handleInputChange('emergencyContactPhone', text)}
              />
            </Card>

            <View style={styles.sectionHeader}>
              <HeartPulse size={18} color={colors.text2} strokeWidth={1.75} />
              <Text style={styles.sectionTitle}>
                Medical Details <Text style={styles.optional}>(Optional)</Text>
              </Text>
            </View>
            <View style={styles.selectRow}>
              <SelectBox label="Blood Group" value={formData.bloodGroup} onPress={() => showDropdown('bloodGroup')} />
              <SelectBox label="Age Range" value={formData.ageRange} onPress={() => showDropdown('ageRange')} />
            </View>
            <View style={styles.notesBlock}>
              <Text style={styles.label}>Medical Notes</Text>
              <TextInput
                accessibilityLabel="Medical Notes"
                style={styles.notes}
                placeholder="Briefly list any allergies or chronic conditions..."
                placeholderTextColor={colors.text3}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                value={formData.medicalNotes}
                onChangeText={(text) => handleInputChange('medicalNotes', text)}
              />
            </View>
          </View>
        </ScrollView>

        <View style={styles.bottom}>
          <View style={styles.bottomInner}>
            <Button label={submitting ? 'Saving profile…' : 'Save Profile'} icon={Check} iconPosition="right" disabled={submitting || !isFormValid()} onPress={handleSubmit} />
          </View>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={dropdownVisible} transparent animationType="none" onRequestClose={closeDropdown}>
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeDropdown} accessibilityRole="button" accessibilityLabel="Close" />
          <Animated.View style={styles.sheet} entering={reduced ? undefined : sheetEnter}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{getDropdownTitle()}</Text>
              <IconButton icon={X} onPress={closeDropdown} accessibilityLabel="Close" size={36} />
            </View>
            <FlatList
              data={getDropdownOptions()}
              keyExtractor={(item) => item}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const selected = currentDropdown ? formData[currentDropdown] === item : false;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => selectOption(item)}
                    style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                  >
                    <Text style={styles.optionText}>{item}</Text>
                    {selected ? <Check size={18} color={colors.text} strokeWidth={2} /> : null}
                  </Pressable>
                );
              }}
            />
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 24 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  title: { ...typography.titleLarge, color: colors.text, marginTop: 16 },
  subtitle: { ...typography.body, color: colors.text2, marginTop: 4 },
  highlight: { color: colors.text, fontFamily: fonts.medium },
  sectionLabel: { ...typography.overline, color: colors.text3, marginTop: 24, marginBottom: 8 },
  phoneCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  phoneText: { ...typography.label, color: colors.text, flex: 1 },
  fields: { gap: 16, marginTop: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28 },
  sectionTitle: { ...typography.headline, color: colors.text },
  optional: { ...typography.caption, color: colors.text3 },
  selectRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  label: { ...typography.caption, color: colors.text2, marginBottom: 6 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  selectText: { ...typography.label, color: colors.text },
  selectPlaceholder: { color: colors.text3, fontFamily: fonts.regular },
  notesBlock: { marginTop: 16 },
  notes: {
    minHeight: 104,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  bottom: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  bottomInner: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  modalRoot: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.surface1,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitle: { ...typography.title, color: colors.text },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 4 },
  optionPressed: { backgroundColor: colors.pressed },
  optionText: { ...typography.label, color: colors.text },
});

export default CivilianProfileScreen;
