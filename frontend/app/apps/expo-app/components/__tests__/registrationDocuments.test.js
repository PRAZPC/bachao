import RegistrationDraft from '../../app/services/registrationDraft';

jest.mock('../../app/services/api', () => ({ UserService: {} }));
jest.mock('../../app/services/api/client', () => ({ __esModule: true, default: {} }));

const empty = { citizenshipFront: null, citizenshipBack: null, photo: null };
beforeEach(() => RegistrationDraft.clear());

test('reopening Documents restores partial selections before Continue', () => {
  RegistrationDraft.start('phone-a', 'session-a');
  RegistrationDraft.selectPhoto('citizenshipFront')('front-uri');
  RegistrationDraft.selectPhoto('photo')('portrait-uri');
  expect(RegistrationDraft.getPhotos()).toEqual({
    citizenshipFront: 'front-uri', citizenshipBack: null, photo: 'portrait-uri',
  });
});

test('verifying the same phone preserves photos and invalidates an older picker', () => {
  RegistrationDraft.start('phone-a', 'session-a');
  RegistrationDraft.selectPhoto('photo')('portrait-uri');
  const late = RegistrationDraft.selectPhoto('citizenshipBack');
  RegistrationDraft.start('phone-a', 'session-b');
  expect(late('late-uri')).toBeNull();
  expect(RegistrationDraft.getPhotos()).toEqual({ ...empty, photo: 'portrait-uri' });
});

test('changing phones clears all selections and rejects the previous picker', () => {
  RegistrationDraft.start('phone-a', 'session-a');
  RegistrationDraft.selectPhoto('citizenshipFront')('front-uri');
  const late = RegistrationDraft.selectPhoto('photo');
  RegistrationDraft.start('phone-b', 'session-b');
  expect(late('old-portrait')).toBeNull();
  expect(RegistrationDraft.getPhotos()).toEqual(empty);
});

test('ending registration releases the documents even if the same phone returns', () => {
  RegistrationDraft.start('phone-a', 'session-a');
  RegistrationDraft.selectPhoto('photo')('portrait-uri');
  RegistrationDraft.clear();
  expect(RegistrationDraft.hasSession()).toBe(false);
  RegistrationDraft.start('phone-a', 'session-b');
  expect(RegistrationDraft.getPhotos()).toEqual(empty);
});

test('reopening a role restores its own unfinished fields', () => {
  RegistrationDraft.start('phone-a', 'first-session');
  RegistrationDraft.openField('guardian.formData', {}).save({ name: 'Test Guardian' });
  RegistrationDraft.openField('volunteer-kyc.ownerAge', '').save('28');
  expect(RegistrationDraft.openField('guardian.formData', {}).initial)
    .toEqual({ name: 'Test Guardian' });
  expect(RegistrationDraft.openField('organization.ownerAge', '').initial).toBe('');
  expect(RegistrationDraft.openField('volunteer-kyc.ownerAge', '').initial).toBe('28');
});

test('renewing verification preserves fields and ignores writes from the previous form', () => {
  RegistrationDraft.start('phone-a', 'first-session');
  const previous = RegistrationDraft.openField('civilian.formData', {});
  previous.save({ name: 'First value' });
  RegistrationDraft.start('phone-a', 'renewed-session');
  previous.save({ name: 'Late value' });
  expect(RegistrationDraft.openField('civilian.formData', {}).initial)
    .toEqual({ name: 'First value' });
});

test('switching phones or ending registration releases role fields', () => {
  RegistrationDraft.start('phone-a', 'first-session');
  const previous = RegistrationDraft.openField('guardian.certificateUri', null);
  previous.save('certificate-a');
  RegistrationDraft.start('phone-b', 'second-session');
  previous.save('late-certificate-a');
  const current = RegistrationDraft.openField('guardian.certificateUri', null);
  expect(current.initial).toBeNull();
  current.save('certificate-b');
  RegistrationDraft.clear();
  expect(RegistrationDraft.openField('guardian.certificateUri', null).initial).toBeNull();
});

test('a form opened outside registration does not seed a later registration', () => {
  const standalone = RegistrationDraft.openField('organization.ownerAge', '');
  standalone.save('35');
  RegistrationDraft.start('phone-a', 'first-session');
  standalone.save('36');
  expect(RegistrationDraft.openField('organization.ownerAge', '').initial).toBe('');
});

test('an expired registration cannot accept new picker results and re-verifying the same phone keeps its draft', () => {
  RegistrationDraft.start('phone-a', 'session-a');
  RegistrationDraft.selectPhoto('citizenshipFront')('front-uri');
  RegistrationDraft.openField('civilian.formData', {}).save({ name: 'Citizen' });
  const pendingPicker = RegistrationDraft.selectPhoto('citizenshipBack');
  RegistrationDraft.expireSession();
  expect(RegistrationDraft.hasSession()).toBe(false);
  expect(RegistrationDraft.getPhone()).toBe('phone-a');
  expect(pendingPicker('late-result')).toBeNull();
  RegistrationDraft.start('phone-a', 'renewed');
  expect(RegistrationDraft.getPhotos()).toEqual({ ...empty, citizenshipFront: 'front-uri' });
  expect(RegistrationDraft.openField('civilian.formData', {}).initial).toEqual({ name: 'Citizen' });
});
