import { Image, StyleSheet, Text, View } from 'react-native';
import { authFonts } from '../../app/config/authTheme';

export const organizationLogoKey = (session: number, id: number) => ['profile', 'organization-logo', session, id] as const;

export function OrganizationLogo({ name, uri, size, round = false }: { name: string; uri?: string | null; size: number; round?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
  const box = { width: size, height: size, borderRadius: round ? size / 2 : Math.round(size / 3) };
  return <View accessible={false} style={[styles.box, box]}>
    {uri ? <Image source={{ uri }} fadeDuration={0} style={box} /> :
      <Text style={[styles.initials, { fontSize: Math.round(size * .35) }]}>{initials}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#EDEBFA', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { color: '#363B7C', fontFamily: authFonts.bold },
});
