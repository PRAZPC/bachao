/**
 * Sends an organization application. During sign-up the owner's account is created first.
 */
import { OrganizationsService } from './api/organization.service';
import RegistrationDraft, { appendImage } from './registrationDraft';

export interface OrganizationApplication {
  ownerName: string;
  ownerEmail: string;
  ownerAge?: number;
  organizationName: string;
  organizationType: string;
  documentUri: string;
}

export async function submitOrganizationApplication(a: OrganizationApplication): Promise<void> {
  // No session means the account already exists, for example on a second try.
  if (RegistrationDraft.hasSession()) {
    if (!a.ownerAge) throw new Error('Enter your age in whole years.');
    await RegistrationDraft.submit({ name: a.ownerName.trim(), age: a.ownerAge, email: a.ownerEmail.trim() });
  }
  const form = new FormData();
  form.append('name', a.organizationName.trim());
  form.append('organization_type', a.organizationType);
  await appendImage(form, 'document', a.documentUri, 'document.jpg');
  await OrganizationsService.register(form);
}
