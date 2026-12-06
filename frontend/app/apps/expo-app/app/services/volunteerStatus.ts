/**
 * Logic for the volunteer status screen, kept apart from the screen so it can be tested.
 */
import type { MyVolunteerApplication } from './api/volunteer.service';

type Stage = MyVolunteerApplication['stage'];

const STEPS: { key: Stage; label: string }[] = [
  { key: 'submitted', label: 'Application submitted' },
  { key: 'verified', label: 'Documents verified' },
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
      return 'Waiting for Bachao staff to check your documents.';
    case 'verified':
      return 'Your documents are verified. Waiting for final approval.';
    case 'approved':
      return 'Your volunteer application is approved. Volunteer alerts are not available yet.';
    case 'rejected':
      return 'This application was rejected.';
    default:
      return 'Status unknown.';
  }
}
