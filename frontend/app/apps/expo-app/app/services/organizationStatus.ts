/**
 * Logic for the organization status screen, kept apart from the screen so it can be tested.
 */
import type { MyOrganization } from './api/organization.service';

type Stage = MyOrganization['stage'];

const STEPS: { key: Stage; label: string }[] = [
  { key: 'submitted', label: 'Application submitted' },
  { key: 'verified', label: 'Document verified' },
  { key: 'meeting_scheduled', label: 'Meeting scheduled' },
  { key: 'terms_agreed', label: 'Terms agreed' },
  { key: 'approved', label: 'Approved' },
];

/** The steps with the ones already reached marked; empty for a rejected or unknown stage. */
export function stageSteps(stage: Stage): { key: Stage; label: string; reached: boolean }[] {
  const at = STEPS.findIndex((s) => s.key === stage);
  if (at < 0) return [];
  return STEPS.map((s, i) => ({ ...s, reached: i <= at }));
}

export function stageMessage(stage: Stage): string {
  switch (stage) {
    case 'submitted':
      return 'Waiting for Bachao staff to check your document.';
    case 'verified':
      return 'Your document is verified. Staff will schedule a meeting.';
    case 'meeting_scheduled':
      return 'A meeting has been scheduled.';
    case 'terms_agreed':
      return 'Terms are agreed. Waiting for final approval.';
    case 'approved':
      return 'Your organization is approved.';
    case 'rejected':
      return 'This application was rejected.';
    default:
      return 'Status unknown.';
  }
}

/** Date and time exactly as the server stores them (no time zone conversion). */
export function formatDateTime(iso?: string | null): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || '');
  return m ? `${m[1]} ${m[2]}` : '';
}
