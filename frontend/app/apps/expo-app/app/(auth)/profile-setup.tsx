import { useEffect, useRef, useState } from 'react';
import {
  BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput,
  View, useWindowDimensions, type TextInputProps,
} from 'react-native';
import { useIsFocused } from 'expo-router';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileBlank } from '../../components/auth/profile/ProfileBlank';
import {
  ProfileChoiceBlank, ProfileChoices, profileRoles, profileBloodGroups,
  type ProfileBloodGroup, type ProfileRole,
} from '../../components/auth/profile/ProfileChoices';
import { ProfileHint, ProfileProgress, type ProfileHintPosition } from '../../components/auth/profile/ProfileMotion';
import { ProfileSave } from '../../components/auth/profile/ProfileSave';
import { ProfileSentence } from '../../components/auth/profile/ProfileSentence';
import { authColors } from '../config/authTheme';
import { useRegistrationField } from '../hooks/useRegistrationField';
import RegistrationDraft, { RegistrationPhotoRejected } from '../services/registrationDraft';

const fields = [
  { key: 'name', label: 'Full name', prefix: 'I\u2019m', suffix: '.', placeholder: 'your name', input: { autoComplete: 'name', autoCapitalize: 'words' } },
  { key: 'age', label: 'Age', prefix: 'I\u2019m', suffix: 'years old.', placeholder: 'age', input: { keyboardType: 'number-pad', maxLength: 3 } },
  { key: 'email', label: 'Email address', prefix: 'Reach me at', suffix: '.', placeholder: 'email', input: { keyboardType: 'email-address', autoComplete: 'email', autoCapitalize: 'none', autoCorrect: false, spellCheck: false } },
  { key: 'telephone', label: 'Emergency contact', prefix: 'In an emergency, call', suffix: '.', placeholder: 'phone number', input: { keyboardType: 'phone-pad' } },
] as const satisfies ReadonlyArray<{
  key: string; label: string; prefix: string; suffix: string; placeholder: string; input: TextInputProps;
}>;

type Field = typeof fields[number]['key'];
type Form = Record<Field, string> & { blood: ProfileBloodGroup | ''; role: ProfileRole };
type Validation = Partial<Record<Field, string>>;
type Active = Field | 'blood' | 'role' | null;

const initial: Form = { name: '', age: '', email: '', telephone: '', blood: '', role: 'Citizen' };
const roleHint = 'You start as a Citizen. You can apply for a role from Profile once your identity is verified.';

function validate(field: Field, raw: string) {
  const value = raw.trim();
  switch (field) {
    case 'name': return value ? '' : 'Enter your full name.';
    case 'age': return !value ? 'Enter your age.' :
      /^\d+$/.test(value) && Number(value) <= 120 ? '' : 'Enter a whole number from 0 to 120.';
    case 'email': return !value ? 'Enter your email address.' :
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'Enter a valid email, like name@example.com.';
    case 'telephone': return !value ? 'Enter an emergency contact number.' :
      /^\+?[\d -]{7,18}$/.test(value) ? '' : 'Enter a valid phone number.';
  }
}

export default function ProfileSetupScreen() {
  const router = useRouter();
  const { resumeGuestDraft } = useLocalSearchParams<{ resumeGuestDraft?: string }>();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width, 440);
  const [previousDetails] = useState(() => RegistrationDraft.openField('civilian.formData', {
    fullName: '', email: '', emergencyContactName: '', emergencyContactPhone: '', bloodGroup: '',
  }).initial);
  const savedBlood = profileBloodGroups.find(group => group === previousDetails.bloodGroup) ?? '';
  const [form, setForm] = useRegistrationField<Form>('profile.setup', {
    ...initial, name: previousDetails.fullName, email: previousDetails.email,
    telephone: previousDetails.emergencyContactPhone, blood: savedBlood,
  });
  const [errors, setErrors] = useState<Validation>({});
  const [active, setActive] = useState<Active>(null);
  const [keyboard, setKeyboard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState<ProfileHintPosition | null>(null);
  const [interaction, setInteraction] = useState(0);
  const opened = useRef(false);
  const submitting = useRef(false);
  const root = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const inputs = useRef<Partial<Record<Field, TextInput | null>>>({});
  const positions = useRef<Partial<Record<Exclude<Active, null>, number>>>({});
  const focusField = useRef<Field | null>(null);
  const alive = useRef(true);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = fields.every(({ key }) => !!form[key].trim());
  const count = fields.filter(({ key }) => form[key].trim() && !errors[key]).length;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(focusTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!focused) return;
    if (Platform.OS !== 'android') return;
    const blockBack = BackHandler.addEventListener('hardwareBackPress', () => submitting.current);
    return () => blockBack.remove();
  }, [focused]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboard(true);
      const key = focusField.current;
      const y = key && positions.current[key];
      if (key && typeof y === 'number') {
        scroll.current?.scrollTo({ y: Math.max(0, y - (key === 'telephone' ? 40 : 90)), animated: !reduced });
      }
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, [reduced]);

  useEffect(() => {
    if (!focused || active || ready || reduced || saving) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      const key = fields.find(item => !form[item.key].trim())?.key;
      const input = key && inputs.current[key];
      if (!input) return;
      input.measureInWindow((x, y, blankWidth, height) => {
        root.current?.measureInWindow((rootX, rootY) => {
          if (!cancelled && height > 0 && y >= rootY && y - rootY < 650) {
            setHint({ x: x - rootX + blankWidth / 2, y: y - rootY + height * 0.72 });
          }
        });
      });
    }, opened.current ? 5200 : 3200);
    opened.current = true;
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, focused, form, interaction, ready, reduced, saving]);

  function interact() {
    setHint(null);
    setInteraction(value => value + 1);
  }

  function focus(key: Field) {
    focusField.current = key;
    setActive(key);
    interact();
    clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      const y = positions.current[key];
      if (typeof y === 'number') {
        scroll.current?.scrollTo({ y: Math.max(0, y - (key === 'telephone' ? 40 : 90)), animated: !reduced });
      }
    }, 60);
  }

  function blur(key: Field) {
    if (focusField.current === key) focusField.current = null;
    setActive(current => current === key ? null : current);
    if (!submitting.current) setErrors(current => ({ ...current, [key]: current[key] || validate(key, form[key]) }));
  }

  function input(key: Field, value: string) {
    interact();
    setForm(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
    setFailed(false);
  }

  function toggleChoice(next: 'blood' | 'role') {
    Keyboard.dismiss();
    interact();
    setActive(current => current === next ? null : next);
    clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      const y = positions.current[next];
      if (typeof y === 'number') scroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: !reduced });
    }, 160);
  }

  async function save() {
    if (submitting.current) return;
    const checks = Object.fromEntries(fields.map(({ key }) => [key, validate(key, form[key])])) as Validation;
    const first = fields.find(({ key }) => checks[key]);
    setErrors(checks);
    if (first) {
      inputs.current[first.key]?.focus();
      return;
    }

    submitting.current = true;
    setSaving(true);
    setFailed(false);
    setHint(null);
    setActive(null);
    Keyboard.dismiss();
    try {
      await RegistrationDraft.submit({
        name: form.name.trim(), age: Number(form.age.trim()), email: form.email.trim(),
        emergencyContactPhone: form.telephone.trim(),
        emergencyContactName: form.telephone.trim() === previousDetails.emergencyContactPhone.trim()
          ? previousDetails.emergencyContactName.trim() : undefined,
        bloodGroup: form.blood,
      });
      if (alive.current) router.replace(resumeGuestDraft ? { pathname: '/(online)/home', params: { resumeGuestDraft } } : '/(online)/home');
    } catch (cause) {
      if (!alive.current) return;
      const issue = cause instanceof Error ? cause.message : '';
      if (/^Invalid or expired session$|^Invalid session or incomplete previous steps$/.test(issue)) {
        RegistrationDraft.expireSession();
        router.replace(resumeGuestDraft ? { pathname: '/(auth)/document-upload', params: { resumeGuestDraft } } : '/(auth)/document-upload');
      } else if (cause instanceof RegistrationPhotoRejected) {
        router.dismissTo({ pathname: '/(auth)/document-upload', params: { invalidPhoto: cause.slot, ...(resumeGuestDraft ? { resumeGuestDraft } : {}) } });
      } else if (cause instanceof Error && cause.message === 'User with this email already exists') {
        setErrors(current => ({ ...current, email: 'This email is already registered. Use a different one.' }));
        const y = positions.current.email;
        if (typeof y === 'number') scroll.current?.scrollTo({ y: Math.max(0, y - 45), animated: !reduced });
      } else {
        setFailed(true);
      }
    } finally {
      submitting.current = false;
      if (alive.current) setSaving(false);
    }
  }

  if (!RegistrationDraft.hasSession() && !saving) return <Redirect href="/(auth)/document-upload" />;

  return (
    <View ref={root} collapsable={Platform.OS === 'web' ? undefined : false} style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={[styles.panel, { paddingTop: Math.max(52, insets.top + 10), width: panelWidth }]}>
          <ScrollView
            ref={scroll}
            style={styles.flex}
            contentContainerStyle={[styles.sentences, !ready && styles.withProgress]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={interact}
          >
            {fields.map(({ key, label, prefix, suffix, placeholder, input: settings }, index) => (
              <View key={key} onLayout={event => { positions.current[key] = event.nativeEvent.layout.y; }}>
                <ProfileSentence prefix={prefix} suffix={suffix} index={index} active={active === key}
                  dimmed={active !== null && active !== key} saving={saving} reduced={reduced} error={errors[key]}>
                  <ProfileBlank
                    {...settings}
                    inputRef={node => { inputs.current[key] = node; }}
                    accessibilityLabel={label}
                    accessibilityHint={errors[key]}
                    maximum={panelWidth - 74}
                    active={active === key}
                    error={!!errors[key]}
                    reduced={reduced}
                    placeholder={placeholder}
                    value={form[key]}
                    editable={!saving}
                    onFocus={() => focus(key)}
                    onBlur={() => blur(key)}
                    onChangeText={value => input(key, value)}
                    returnKeyType={index < fields.length - 1 ? 'next' : 'done'}
                    blurOnSubmit={index === fields.length - 1}
                    onSubmitEditing={() => {
                      const next = fields[index + 1];
                      if (next) inputs.current[next.key]?.focus();
                      else Keyboard.dismiss();
                    }}
                  />
                </ProfileSentence>
              </View>
            ))}
            <View onLayout={event => { positions.current.blood = event.nativeEvent.layout.y; }}>
              <ProfileSentence prefix="My blood group is" suffix="." index={4} active={active === 'blood'}
                dimmed={active !== null && active !== 'blood'} saving={saving} reduced={reduced}
                options={<ProfileChoices values={profileBloodGroups} selected={form.blood} open={active === 'blood'}
                  disabled={saving} reduced={reduced} columns={4} onSelect={value => {
                    setForm(current => ({ ...current, blood: current.blood === value ? '' : value }));
                    setActive(null);
                  }} />}>
                <ProfileChoiceBlank label="Blood group" value={form.blood} active={active === 'blood'}
                  disabled={saving} reduced={reduced} onPress={() => toggleChoice('blood')} />
              </ProfileSentence>
            </View>
            <View onLayout={event => { positions.current.role = event.nativeEvent.layout.y; }}>
              <ProfileSentence prefix={'I\u2019m joining as a'} suffix="." index={5} active={active === 'role'}
                dimmed={active !== null && active !== 'role'} saving={saving} reduced={reduced}
                options={<ProfileChoices values={profileRoles} selected={form.role} open={active === 'role'}
                  disabled={saving} reduced={reduced} columns={3} hint={form.role === 'Citizen' ? undefined : roleHint}
                  onSelect={role => setForm(current => ({ ...current, role }))} />}>
                <ProfileChoiceBlank label="Role" value={form.role} active={active === 'role'}
                  disabled={saving} reduced={reduced} onPress={() => toggleChoice('role')} />
              </ProfileSentence>
            </View>
          </ScrollView>
          <ProfileProgress count={count} hidden={ready || keyboard} reduced={reduced} />
          {ready && <ProfileSave saving={saving} failed={failed} reduced={reduced}
            keyboard={keyboard} bottomInset={insets.bottom} width={panelWidth - 60} onSave={save} />}
        </View>
      </KeyboardAvoidingView>
      {hint && !active && !ready && !reduced && focused && <ProfileHint position={hint} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.paper },
  flex: { flex: 1 },
  panel: { flex: 1, alignSelf: 'center' },
  sentences: { flexGrow: 1, paddingHorizontal: 30, justifyContent: 'center', gap: 16 },
  withProgress: { paddingBottom: 112 },
});
