import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { setSmsFallbackEnabled, smsFallbackEnabled } from '../../app/services/smsFallbackPreference';
import { authColors, authFonts } from '../../app/config/authTheme';

const toggleEase = Easing.bezier(0.22, 1, 0.36, 1);

export function ProfilePreferences({ demo, smsConfigured, reduced, onSignOut }: {
  demo: boolean; smsConfigured: boolean; reduced: boolean; onSignOut: () => void;
}) {
  const [smsDemo, setSmsDemo] = useState(true);
  const [deviceFallback, setDeviceFallback] = useState<boolean>();
  const [savingFallback, setSavingFallback] = useState(false);
  const [fallbackError, setFallbackError] = useState('');
  const fallbackInFlight = useRef(false);
  useEffect(() => {
    if (demo) return;
    let current = true;
    void smsFallbackEnabled().then(enabled => {
      if (current) setDeviceFallback(enabled);
    });
    return () => { current = false; };
  }, [demo]);

  async function toggleFallback() {
    if (fallbackInFlight.current || deviceFallback === undefined) return;
    fallbackInFlight.current = true;
    setSavingFallback(true);
    setFallbackError('');
    try {
      await setSmsFallbackEnabled(!deviceFallback);
      setDeviceFallback(!deviceFallback);
    } catch {
      setFallbackError('Couldn’t update SMS fallback. Try again.');
    } finally {
      fallbackInFlight.current = false;
      setSavingFallback(false);
    }
  }

  const [shareDemo, setShareDemo] = useState(true);
  return <View style={styles.panel}>
    <PreferenceSwitch title="SMS fallback" detail={demo || smsConfigured
      ? 'If the connection drops, prepare a draft on this device'
      : 'Applies when SMS reporting is available on this device'}
      value={demo ? smsDemo : deviceFallback ?? true} reduced={reduced}
      onToggle={demo ? () => setSmsDemo(value => !value)
        : deviceFallback !== undefined && !savingFallback ? () => void toggleFallback() : undefined} />
    {!!fallbackError && <Text accessibilityRole="alert" style={styles.fallbackError}>{fallbackError}</Text>}
    <PreferenceSwitch title="Share location with guardians" detail="Only during a report"
      value={demo ? shareDemo : true} reduced={reduced} onToggle={demo ? () => setShareDemo(value => !value) : undefined} />
    <View style={[styles.row, styles.divider]}>
      <View style={styles.text}>
        <Text style={styles.label}>Language</Text>
        <Text style={styles.detail}>Choose app language</Text>
      </View>
      <View style={styles.segment} accessibilityLabel="English selected. Nepali is unavailable.">
        <Text style={[styles.language, styles.activeLanguage]}>English</Text>
        <Text style={styles.language}>नेपाली</Text>
      </View>
    </View>
    <Pressable accessibilityRole="button" disabled={demo} onPress={onSignOut} style={styles.row}>
      <Text style={styles.signOut}>Sign out</Text>
    </Pressable>
  </View>;
}

function PreferenceSwitch({ title, detail, value, reduced, onToggle }: {
  title: string; detail: string; value: boolean; reduced: boolean; onToggle?: () => void;
}) {
  const slide = useRef(new Animated.Value(value ? 18 : 0)).current;
  useEffect(() => {
    if (reduced) { slide.setValue(value ? 18 : 0); return; }
    const animation = Animated.timing(slide, {
      toValue: value ? 18 : 0, duration: 400, easing: toggleEase, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, slide, value]);

  return <View style={[styles.row, styles.divider]}>
    <View style={styles.text}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
    <Pressable accessibilityRole="switch" accessibilityLabel={title}
      accessibilityState={{ checked: value, disabled: !onToggle }}
      disabled={!onToggle} onPress={onToggle} style={[styles.track, value && styles.trackOn]}>
      <Animated.View pointerEvents="none" style={[styles.knob, { transform: [{ translateX: slide }] }]} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  panel: { borderRadius: 24, borderColor: 'rgba(255,255,255,.75)', borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,.68)', paddingVertical: 2, overflow: 'hidden' },
  row: { minHeight: 66, flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, gap: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(17,17,19,.07)' },
  text: { flex: 1, minWidth: 0 },
  label: { color: authColors.ink, fontFamily: authFonts.bold, fontSize: 14, lineHeight: 21 },
  detail: { color: authColors.muted, fontFamily: authFonts.body, fontSize: 12, lineHeight: 18 },
  fallbackError: { color: authColors.error, fontFamily: authFonts.semibold, paddingHorizontal: 16, paddingTop: 8 },
  track: { width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: '#D6D6DA' },
  trackOn: { backgroundColor: '#3DB58C' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  segment: { minHeight: 38, width: 140, borderRadius: 19, borderWidth: 1, borderColor: authColors.line,
    padding: 3, backgroundColor: authColors.soft, flexDirection: 'row', alignItems: 'center' },
  language: { flex: 1, minHeight: 30, borderRadius: 15, textAlign: 'center', textAlignVertical: 'center',
    color: authColors.muted, fontFamily: authFonts.semibold, fontSize: 12.5, lineHeight: 30 },
  activeLanguage: { color: authColors.ink, backgroundColor: '#fff', fontFamily: authFonts.bold },
  signOut: { color: authColors.red, fontFamily: authFonts.bold, fontSize: 14 },
});
