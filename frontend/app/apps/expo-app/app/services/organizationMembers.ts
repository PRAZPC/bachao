/**
 * Logic for the organization members screen, kept apart from the screen so it can be tested.
 */
import type { MyOrganization, OrganizationMember } from './api/organization.service';

/** 10 digits, or 977 plus 10 digits; spaces, dashes and a leading + are ignored. The server checks again. */
export function phoneLooksValid(text: string): boolean {
  const digits = String(text || '').replace(/\D/g, '');
  return digits.length === 10 || (digits.length === 13 && digits.startsWith('977'));
}

export function roleLabel(role: string): string {
  return String(role || '').toLowerCase() || 'member';
}

/** Owner first, then by name (people without a name last). */
export function sortMembers(members: OrganizationMember[]): OrganizationMember[] {
  const copy = members.slice();
  return copy.sort((a, b) => {
    if ((a.role === 'owner') !== (b.role === 'owner')) return a.role === 'owner' ? -1 : 1;
    const an = (a.name || '').toLowerCase();
    const bn = (b.name || '').toLowerCase();
    if (an === bn) return a.user_id - b.user_id;
    if (!an) return 1;
    if (!bn) return -1;
    return an < bn ? -1 : 1;
  });
}

/** The owner can never be removed; everyone else only where the viewer may manage an approved organization. */
export function canRemoveMember(
  org: Pick<MyOrganization, 'stage' | 'can_manage_members'> | null,
  member: Pick<OrganizationMember, 'role'>,
): boolean {
  return !!org && org.stage === 'approved' && org.can_manage_members === true && member.role !== 'owner';
}

/** Roles the viewer can give this member: none for the owner or without permission. */
export function roleChoices(
  org: Pick<MyOrganization, 'stage' | 'can_manage_members' | 'assignable_roles'> | null,
  member: Pick<OrganizationMember, 'role'>,
): string[] {
  if (!org || org.stage !== 'approved' || org.can_manage_members !== true || member.role === 'owner') return [];
  return (org.assignable_roles || []).filter((r) => r !== 'owner' && r !== member.role);
}

/** Plain words for a refused add or remove. The server's own message is shown for 4xx answers. */
export function describeMemberError(error: any, action: 'add' | 'remove' | 'role'): string {
  const code = typeof error?.statusCode === 'number' ? error.statusCode : 0;
  const detail = error?.data?.detail;
  if (code === 0) return 'Could not reach the server. Check your connection and try again.';
  if (code === 401) return 'Your sign-in is no longer valid. Sign in again.';
  if (code >= 500) return 'The server had a problem. Try again.';
  if (code >= 400 && typeof detail === 'string' && detail.trim()) return detail;
  if (action === 'role') return 'The role was not changed.';
  return action === 'add' ? 'The member was not added.' : 'The member was not removed.';
}
