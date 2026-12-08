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
