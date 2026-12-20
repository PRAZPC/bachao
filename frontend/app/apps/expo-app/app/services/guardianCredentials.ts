import ApiClient from './api/client';
import { appendImage } from './registrationDraft';

export const guardianCredentialKinds = ['First aid', 'Vehicle', 'Licence', 'Other'] as const;
export type GuardianCredentialKind = typeof guardianCredentialKinds[number];

export type GuardianCredential = {
  id: number;
  kind: GuardianCredentialKind;
  details: string;
  status: 'pending' | 'approved' | 'rejected';
  reference: string;
  created_at: string;
  reviewed_at: string | null;
  review_note: string | null;
};

const endpoint = '/guardians/credentials';
export const guardianCredentialsKey = ['profile', 'guardian-credentials'] as const;

export function listGuardianCredentials() {
  return ApiClient.get<{ credentials: GuardianCredential[] }>(endpoint, undefined, { retries: 0 });
}

export async function submitGuardianCredential(kind: GuardianCredentialKind, details: string, uri: string, requestKey: string) {
  const form = new FormData();
  form.append('kind', kind);
  form.append('details', details);
  form.append('request_key', requestKey);
  await appendImage(form, 'document', uri, 'guardian-credential');
  return ApiClient.upload<GuardianCredential>(endpoint, form, { retries: 0, timeoutMs: 30000 });
}

export function removeGuardianCredential(id: number) {
  return ApiClient.delete<{ id: number }>(endpoint + '/' + id);
}
