/**
 * Sends a volunteer application. During sign-up the account is created first.
 */
import { VolunteersService } from './api/volunteer.service';
import RegistrationDraft, { appendImage } from './registrationDraft';

export interface VolunteerDocuments {
  profilePhoto?: string | null;
  medicalId?: string | null;
  policeId?: string | null;
  certifications?: string | null;
  additionalCert1?: string | null;
  additionalCert2?: string | null;
}

export interface VolunteerApplicationInput {
  ownerName: string;
  ownerEmail: string;
  ownerAge?: number;
  licenseNumber: string;
  specialization: string;
  yearsOfExperience?: string;
  organization?: string;
  phone?: string;
  documents: VolunteerDocuments;
}

const SLOTS: Array<[keyof VolunteerDocuments, string]> = [
  ['profilePhoto', 'profile_photo'],
  ['medicalId', 'medical_id'],
  ['policeId', 'police_id'],
  ['certifications', 'certifications'],
  ['additionalCert1', 'additional_cert_1'],
  ['additionalCert2', 'additional_cert_2'],
];

export async function submitVolunteerApplication(a: VolunteerApplicationInput): Promise<void> {
  if (!a.documents.profilePhoto) throw new Error('Add your profile photo.');
  // No session means the account already exists, for example on a second try.
  if (RegistrationDraft.hasSession()) {
    if (!a.ownerAge) throw new Error('Enter your age in whole years.');
    await RegistrationDraft.submit({ name: a.ownerName.trim(), age: a.ownerAge, email: a.ownerEmail.trim() });
  }
  const form = new FormData();
  form.append('license_number', a.licenseNumber.trim());
  form.append('specialization', a.specialization);
  const optional: Array<[string, string | undefined]> = [
    ['years_of_experience', a.yearsOfExperience],
    ['organization_name', a.organization],
    ['contact_phone', a.phone],
  ];
  for (const [key, value] of optional) {
    if (value && value.trim()) form.append(key, value.trim());
  }
  for (const [key, field] of SLOTS) {
    const uri = a.documents[key];
    if (uri) await appendImage(form, field, uri, `${field}.jpg`);
  }
  await VolunteersService.register(form);
}
