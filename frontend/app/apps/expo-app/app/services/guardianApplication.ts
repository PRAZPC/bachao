/**
 * Sends a guardian application. During sign-up the account is created first.
 */
import { GuardiansService } from './api/guardians.service';
import RegistrationDraft, { appendImage } from './registrationDraft';

export interface GuardianApplication {
  name: string;
  email: string;
  age: number;
  certificateType: string;
  photoUri: string;
  // Optional details from the form; the server stores them with the application.
  organizationName?: string;
  zone?: string;
  shiftPreference?: string;
  specialization?: string;
}

export async function submitGuardianApplication(a: GuardianApplication): Promise<void> {
  // No session means the account already exists, for example on a second try.
  if (RegistrationDraft.hasSession()) {
    await RegistrationDraft.submit({ name: a.name.trim(), age: a.age, email: a.email.trim() });
  }
  const form = new FormData();
  form.append('certificate_type', a.certificateType);
  const optional: Array<[string, string | undefined]> = [
    ['organization_name', a.organizationName],
    ['zone', a.zone],
    ['shift_preference', a.shiftPreference],
    ['specialization', a.specialization],
  ];
  for (const [key, value] of optional) {
    if (value && value.trim()) form.append(key, value.trim());
  }
  await appendImage(form, 'certificate_photo', a.photoUri, 'certificate.jpg');
  await GuardiansService.register(form);
}
