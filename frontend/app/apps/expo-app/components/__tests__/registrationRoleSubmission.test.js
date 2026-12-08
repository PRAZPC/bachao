import RegistrationDraft from '../../app/services/registrationDraft';
import { submitGuardianApplication } from '../../app/services/guardianApplication';
import { submitOrganizationApplication } from '../../app/services/organizationApplication';
import { submitVolunteerApplication } from '../../app/services/volunteerApplication';
import { GuardiansService } from '../../app/services/api/guardians.service';
import { OrganizationsService } from '../../app/services/api/organization.service';
import { VolunteersService } from '../../app/services/api/volunteer.service';

jest.mock('../../app/services/registrationDraft', () => ({
  __esModule: true,
  default: { hasSession: jest.fn(), submit: jest.fn() },
  appendImage: jest.fn(),
}));
jest.mock('../../app/services/api/guardians.service', () => ({
  GuardiansService: { register: jest.fn() },
}));
jest.mock('../../app/services/api/organization.service', () => ({
  OrganizationsService: { register: jest.fn() },
}));
jest.mock('../../app/services/api/volunteer.service', () => ({
  VolunteersService: { register: jest.fn() },
}));

const owner = { ownerName: 'Test User', ownerAge: 28, ownerEmail: 'test@example.invalid' };
const roles = [
  ['Guardian', submitGuardianApplication, GuardiansService, {
    name: owner.ownerName, age: owner.ownerAge, email: owner.ownerEmail,
    certificateType: 'test', photoUri: 'fixture:certificate',
  }],
  ['Volunteer', submitVolunteerApplication, VolunteersService, {
    ...owner, licenseNumber: 'fixture', specialization: 'test',
    documents: { profilePhoto: 'fixture:photo' },
  }],
  ['Organization', submitOrganizationApplication, OrganizationsService, {
    ...owner, organizationName: 'Test Organization', organizationType: 'test',
    documentUri: 'fixture:document',
  }],
];

let fieldsByForm;
beforeEach(() => {
  jest.resetAllMocks();
  fieldsByForm = new WeakMap();
  jest.spyOn(FormData.prototype, 'append').mockImplementation(function (key, value) {
    const fields = fieldsByForm.get(this) ?? [];
    fields.push([key, value]);
    fieldsByForm.set(this, fields);
  });
});
afterEach(() => jest.restoreAllMocks());

test.each(roles)('%s retries the application after account creation succeeds', async (
  _label, submit, service, input,
) => {
  let hasSession = true;
  RegistrationDraft.hasSession.mockImplementation(() => hasSession);
  RegistrationDraft.submit.mockImplementation(async () => { hasSession = false; });
  service.register.mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce({});

  await expect(submit(input)).rejects.toThrow('connection lost');
  await submit(input);

  expect(RegistrationDraft.submit).toHaveBeenCalledTimes(1);
  expect(service.register).toHaveBeenCalledTimes(2);
  const [[firstForm], [retryForm]] = service.register.mock.calls;
  expect(retryForm).not.toBe(firstForm);
  const expectedField = {
    Guardian: ['certificate_type', input.certificateType],
    Volunteer: ['license_number', input.licenseNumber],
    Organization: ['name', input.organizationName],
  }[_label];
  expect(fieldsByForm.get(firstForm)).toContainEqual(expectedField);
  expect(fieldsByForm.get(retryForm)).toEqual(fieldsByForm.get(firstForm));
});

test.each(roles)('%s stops before applying when account creation fails', async (
  _label, submit, service, input,
) => {
  RegistrationDraft.hasSession.mockReturnValue(true);
  RegistrationDraft.submit.mockRejectedValueOnce(new Error('registration interrupted'));

  await expect(submit(input)).rejects.toThrow('registration interrupted');
  expect(service.register).not.toHaveBeenCalled();
});
