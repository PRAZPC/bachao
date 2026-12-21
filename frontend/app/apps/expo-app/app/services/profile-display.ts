// Small text helpers for the profile screen (no React, so they can be tested alone).

export interface GuardianStatusInput {
  is_approved: boolean;
  is_available: boolean;
  application_status?: 'pending_approval' | 'approved' | 'rejected';
}

export function textOrNotProvided(value: unknown): string {
  if (value === null || value === undefined) return 'Not provided';
  const text = String(value).trim();
  return text === '' ? 'Not provided' : text;
}

export function formatMemberSince(iso?: string | null): string {
  if (!iso) return 'Not available';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return 'Not available';
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
}

export function formatRole(role?: string | null): string {
  if (!role) return 'User';
  const words = role.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function guardianStatusLabel(guardian: GuardianStatusInput): string {
  if (guardian.application_status === 'rejected') return 'Not approved';
  if (!guardian.is_approved) return 'Pending approval';
  return guardian.is_available ? 'Approved, available for alerts' : 'Approved, not available';
}
