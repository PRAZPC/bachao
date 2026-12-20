import { StyleSheet, Text, View } from 'react-native';
import { Building2, HeartHandshake, ShieldCheck, UserRound } from 'lucide-react-native';

import { authColors } from '../../app/config/authTheme';
import { RoleStatusAction, RoleStatusCard, RoleStatusLabel, roleStatusText } from './RoleStatusSheet';

const roleInfo = {
  citizen: {
    title: 'Citizen',
    description: 'Report emergencies and track help.',
    Icon: UserRound,
  },
  guardian: {
    title: 'Guardian',
    description: 'Respond to emergency alerts in your community.',
    Icon: ShieldCheck,
  },
  volunteer: {
    title: 'Volunteer',
    description: 'Provide medical or logistics support.',
    Icon: HeartHandshake,
  },
  organization: {
    title: 'Organization',
    description: 'Apply on behalf of an NGO or emergency service provider.',
    Icon: Building2,
  },
};

export function AccountRoleCard({ role, status, action, secondaryAction, details }: {
  role: keyof typeof roleInfo;
  status?: { label: string; tone?: 'ok' | 'warn' };
  action?: { label: string; onPress: () => void };
  secondaryAction?: { label: string; onPress: () => void };
  details?: string;
}) {
  const { title, description, Icon } = roleInfo[role];
  return (
    <RoleStatusCard>
      <View style={styles.heading}>
        <View style={styles.icon} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Icon size={21} color={authColors.ink} strokeWidth={1.8} />
        </View>
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={roleStatusText.title}>{title}</Text>
          <Text style={roleStatusText.body}>{description}</Text>
        </View>
      </View>
      {status && <RoleStatusLabel label={status.label} tone={status.tone} />}
      {details && <Text style={roleStatusText.body}>{details}</Text>}
      {action && <RoleStatusAction label={action.label} onPress={action.onPress} variant="secondary" />}
      {secondaryAction && <RoleStatusAction label={secondaryAction.label} onPress={secondaryAction.onPress} variant="ghost" />}
    </RoleStatusCard>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, gap: 2 },
  icon: { width: 44, height: 44, borderRadius: 15, backgroundColor: authColors.soft,
    alignItems: 'center', justifyContent: 'center' },
});
