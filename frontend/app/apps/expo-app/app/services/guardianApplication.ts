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
}

export async function submitGuardianApplication(a: GuardianApplication): Promise<void> {
  // No session means the account already exists, for example on a second try.
  if (RegistrationDraft.hasSession()) {
    await RegistrationDraft.submit({ name: a.name.trim(), age: a.age, email: a.email.trim() });
  }
  const form = new FormData();
  form.append('certificate_type', a.certificateType);
  await appendImage(form, 'certificate_photo', a.photoUri, 'certificate.jpg');
  await GuardiansService.register(form);
}
