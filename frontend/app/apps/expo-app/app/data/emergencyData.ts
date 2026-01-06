// frontend/app/expo-apps/app/data/emergencyData.ts
import { Colors } from '../config/colors';

// ==================== MAIN EMERGENCY TYPES ====================
export const EMERGENCY_TYPES = [
  {
    id: 'medical',
    title: 'Medical',
    subtitle: 'Ambulance',
    icon: 'medical-services' as const,
    color: Colors.medical.icon,
    lightColor: Colors.medical.light,
    borderColor: '#FECACA',
    backendCode: 'M', // Backend SMS code
    emergencyNumber: '102', // Nepal medical emergency
  },
  {
    id: 'police',
    title: 'Police',
    subtitle: 'Security',
    icon: 'local-police' as const,
    color: Colors.police.icon,
    lightColor: Colors.police.light,
    borderColor: '#BFDBFE',
    backendCode: 'P',
    emergencyNumber: '100', // Nepal police
  },
  {
    id: 'fire',
    title: 'Fire',
    subtitle: 'Rescue',
    icon: 'local-fire-department' as const,
    color: Colors.fire.icon,
    lightColor: Colors.fire.light,
    borderColor: '#FED7AA',
    backendCode: 'F',
    emergencyNumber: '101', // Nepal fire
  },
  {
    id: 'guardian',
    title: 'Guardian',
    subtitle: 'Community',
    icon: 'diversity-3' as const,
    color: Colors.guardian.icon,
    lightColor: Colors.guardian.light,
    borderColor: '#DDD6FE',
    backendCode: 'G', // General code for guardian
    emergencyNumber: '112', // General emergency
  },
  {
    id: 'disaster',
    title: 'Disaster',
    subtitle: 'Flood/Quake',
    icon: 'flood' as const,
    color: Colors.disaster.icon,
    lightColor: Colors.disaster.light,
    borderColor: '#FDE68A',
    backendCode: 'N', // Natural disaster
    emergencyNumber: '1144', // Nepal disaster management
  },
  {
    id: 'safety',
    title: 'Safety',
    subtitle: 'Harassment',
    icon: 'shield' as const,
    color: Colors.safety.icon,
    lightColor: Colors.safety.light,
    borderColor: '#FBCFE8',
    backendCode: 'G', // General code for safety
    emergencyNumber: '1098', // Women/Child safety
  },
] as const;

export type EmergencyTypeId = (typeof EMERGENCY_TYPES)[number]['id'];
export type EmergencyTypeIcon = (typeof EMERGENCY_TYPES)[number]['icon'];

// ==================== SUB-EMERGENCY TYPES ====================
export const SUB_EMERGENCY_TYPES = {
  medical: [
    {
      id: 'accident',
      title: 'Vehicle Accident',
      icon: 'car-crash' as const,
      color: '#DC2626',
      lightColor: '#FEF2F2',
      borderColor: '#FECACA',
      backendCode: 'A', // Accident code
      priority: 1, // High priority
    },
    {
      id: 'heart',
      title: 'Heart Attack',
      icon: 'monitor-heart' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'M', // Medical code
      priority: 1,
    },
    {
      id: 'injury',
      title: 'Severe Injury',
      icon: 'personal-injury' as const,
      color: '#EA580C',
      lightColor: '#FFEDD5',
      borderColor: '#FED7AA',
      backendCode: 'M',
      priority: 1,
    },
    {
      id: 'maternity',
      title: 'Maternity',
      icon: 'pregnant-woman' as const,
      color: '#DB2777',
      lightColor: '#FCE7F3',
      borderColor: '#FBCFE8',
      backendCode: 'M',
      priority: 1,
    },
    {
      id: 'breathing',
      title: 'Breathing Difficulty',
      icon: 'air' as const,
      color: '#059669',
      lightColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      backendCode: 'M',
      priority: 1,
    },
    {
      id: 'other',
      title: 'Other Medical',
      icon: 'more-horiz' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'M',
      priority: 3, // Lower priority
    },
  ],
  police: [
    {
      id: 'assault',
      title: 'Assault',
      icon: 'security' as const,
      color: '#2563EB',
      lightColor: '#EFF6FF',
      borderColor: '#BFDBFE',
      backendCode: 'P',
      priority: 1,
    },
    {
      id: 'robbery',
      title: 'Robbery',
      icon: 'money-off' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'P',
      priority: 1,
    },
    {
      id: 'threat',
      title: 'Threat',
      icon: 'warning' as const,
      color: '#DC2626',
      lightColor: '#FEF2F2',
      borderColor: '#FECACA',
      backendCode: 'P',
      priority: 1,
    },
    {
      id: 'missing',
      title: 'Missing Person',
      icon: 'person-search' as const,
      color: '#059669',
      lightColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      backendCode: 'P',
      priority: 1,
    },
    {
      id: 'traffic',
      title: 'Traffic Accident',
      icon: 'traffic' as const,
      color: '#EA580C',
      lightColor: '#FFEDD5',
      borderColor: '#FED7AA',
      backendCode: 'P',
      priority: 2,
    },
    {
      id: 'other',
      title: 'Other Police',
      icon: 'more-horiz' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'P',
      priority: 3,
    },
  ],
  fire: [
    {
      id: 'fire',
      title: 'Fire Outbreak',
      icon: 'local-fire-department' as const,
      color: '#EA580C',
      lightColor: '#FFEDD5',
      borderColor: '#FED7AA',
      backendCode: 'F',
      priority: 1,
    },
    {
      id: 'rescue',
      title: 'Rescue',
      icon: 'emergency' as const,
      color: '#DC2626',
      lightColor: '#FEF2F2',
      borderColor: '#FECACA',
      backendCode: 'F',
      priority: 1,
    },
    {
      id: 'explosion',
      title: 'Explosion',
      icon: 'explosion' as const,
      color: '#D97706',
      lightColor: '#FEF3C7',
      borderColor: '#FDE68A',
      backendCode: 'F',
      priority: 1,
    },
    {
      id: 'gas',
      title: 'Gas Leak',
      icon: 'gas-meter' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'F',
      priority: 1,
    },
    {
      id: 'electrical',
      title: 'Electrical Fire',
      icon: 'electrical-services' as const,
      color: '#059669',
      lightColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      backendCode: 'F',
      priority: 1,
    },
    {
      id: 'other',
      title: 'Other Fire',
      icon: 'more-horiz' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'F',
      priority: 3,
    },
  ],
  guardian: [
    {
      id: 'community',
      title: 'Community Help',
      icon: 'diversity-3' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'G',
      priority: 2,
    },
    {
      id: 'elderly',
      title: 'Elderly Assistance',
      icon: 'elderly' as const,
      color: '#059669',
      lightColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      backendCode: 'G',
      priority: 2,
    },
    {
      id: 'child',
      title: 'Child Safety',
      icon: 'child-care' as const,
      color: '#DB2777',
      lightColor: '#FCE7F3',
      borderColor: '#FBCFE8',
      backendCode: 'G',
      priority: 1,
    },
    {
      id: 'animal',
      title: 'Animal Rescue',
      icon: 'pets' as const,
      color: '#D97706',
      lightColor: '#FEF3C7',
      borderColor: '#FDE68A',
      backendCode: 'G',
      priority: 3,
    },
    {
      id: 'other',
      title: 'Other Guardian',
      icon: 'more-horiz' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'G',
      priority: 3,
    },
  ],
  disaster: [
    {
      id: 'earthquake',
      title: 'Earthquake',
      icon: 'landscape' as const,
      color: '#EA580C',
      lightColor: '#FFEDD5',
      borderColor: '#FED7AA',
      backendCode: 'N',
      priority: 1,
    },
    {
      id: 'flood',
      title: 'Flood',
      icon: 'flood' as const,
      color: '#2563EB',
      lightColor: '#EFF6FF',
      borderColor: '#BFDBFE',
      backendCode: 'N',
      priority: 1,
    },
    {
      id: 'landslide',
      title: 'Landslide',
      icon: 'terrain' as const,
      color: '#059669',
      lightColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      backendCode: 'N',
      priority: 1,
    },
    {
      id: 'storm',
      title: 'Storm',
      icon: 'thunderstorm' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'N',
      priority: 1,
    },
    {
      id: 'other',
      title: 'Other Disaster',
      icon: 'warning' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'N',
      priority: 2,
    },
  ],
  safety: [
    {
      id: 'harassment',
      title: 'Harassment',
      icon: 'shield' as const,
      color: '#DB2777',
      lightColor: '#FCE7F3',
      borderColor: '#FBCFE8',
      backendCode: 'G',
      priority: 1,
    },
    {
      id: 'stalking',
      title: 'Stalking',
      icon: 'visibility-off' as const,
      color: '#7C3AED',
      lightColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      backendCode: 'G',
      priority: 1,
    },
    {
      id: 'domestic',
      title: 'Domestic Violence',
      icon: 'home' as const,
      color: '#DC2626',
      lightColor: '#FEF2F2',
      borderColor: '#FECACA',
      backendCode: 'G',
      priority: 1,
    },
    {
      id: 'theft',
      title: 'Theft',
      icon: 'money-off' as const,
      color: '#D97706',
      lightColor: '#FEF3C7',
      borderColor: '#FDE68A',
      backendCode: 'G',
      priority: 2,
    },
    {
      id: 'other',
      title: 'Other Safety',
      icon: 'more-horiz' as const,
      color: Colors.neutral[500],
      lightColor: Colors.surfaceLight,
      borderColor: Colors.neutral[200],
      backendCode: 'G',
      priority: 3,
    },
  ],
} as const;

export type SubEmergencyType = {
  id: string;
  title: string;
  icon: any;
  color: string;
  lightColor: string;
  borderColor: string;
  backendCode: string;
  priority: number;
};

// ==================== HELPER FUNCTIONS ====================

/**
 * Get emergency type by ID
 */
export function getEmergencyTypeById(id: EmergencyTypeId) {
  return EMERGENCY_TYPES.find((type) => type.id === id);
}

/**
 * Get all sub-emergency types for an emergency type
 */
export function getSubEmergencyTypes(
  emergencyTypeId: EmergencyTypeId,
): readonly SubEmergencyType[] {
  return SUB_EMERGENCY_TYPES[emergencyTypeId] || SUB_EMERGENCY_TYPES.medical;
}

/**
 * Get sub-emergency type by ID
 */
export function getSubEmergencyTypeById(
  emergencyTypeId: EmergencyTypeId,
  subTypeId: string,
): SubEmergencyType | undefined {
  const subTypes = getSubEmergencyTypes(emergencyTypeId);
  return subTypes.find((sub) => sub.id === subTypeId);
}

/**
 * Get backend SMS code for emergency type
 */
export function getBackendCodeForEmergency(
  emergencyTypeId: EmergencyTypeId,
  subTypeId?: string,
): string {
  if (subTypeId) {
    const subType = getSubEmergencyTypeById(emergencyTypeId, subTypeId);
    return (
      subType?.backendCode ||
      getEmergencyTypeById(emergencyTypeId)?.backendCode ||
      'G'
    );
  }
  return getEmergencyTypeById(emergencyTypeId)?.backendCode || 'G';
}

/**
 * Get emergency number for emergency type
 */
export function getEmergencyNumber(emergencyTypeId: EmergencyTypeId): string {
  return getEmergencyTypeById(emergencyTypeId)?.emergencyNumber || '112';
}

/**
 * Get display name for sub-type
 */
export function getSubTypeDisplayName(
  emergencyTypeId: EmergencyTypeId,
  subTypeId: string,
): string {
  const subType = getSubEmergencyTypeById(emergencyTypeId, subTypeId);
  return subType?.title || 'Emergency';
}

/**
 * Filter emergency types by search query
 */
export function filterEmergencyTypes(searchQuery: string) {
  return EMERGENCY_TYPES.filter(
    (type) =>
      type.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      type.subtitle.toLowerCase().includes(searchQuery.toLowerCase()),
  );
}

/**
 * Filter sub-emergency types by search query
 */
export function filterSubEmergencyTypes(
  emergencyTypeId: EmergencyTypeId,
  searchQuery: string,
) {
  const subTypes = getSubEmergencyTypes(emergencyTypeId);
  return subTypes.filter((sub) =>
    sub.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );
}
