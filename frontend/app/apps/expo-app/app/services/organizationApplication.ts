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
  // Optional details from the form; the server stores them with the application.
  zone?: string;
  isPublic?: boolean;
  staffCount?: string;
  shiftHours?: string;
  specialization?: string;
  emergencyVehicles?: string;
  additionalDetails?: string;
  contactPhone?: string;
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
  const optional: Array<[string, string | undefined]> = [
    ['zone', a.zone],
    ['staff_count', a.staffCount],
    ['shift_hours', a.shiftHours],
    ['specialization', a.specialization],
    ['emergency_vehicles', a.emergencyVehicles],
    ['additional_details', a.additionalDetails],
    ['contact_phone', a.contactPhone],
  ];
  for (const [key, value] of optional) {
    if (value && value.trim()) form.append(key, value.trim());
  }
  if (typeof a.isPublic === 'boolean') form.append('is_public', a.isPublic ? 'true' : 'false');
  await appendImage(form, 'document', a.documentUri, 'document.jpg');
  await OrganizationsService.register(form);
}
