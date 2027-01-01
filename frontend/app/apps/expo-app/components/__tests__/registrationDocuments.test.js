import { File, Paths } from 'expo-file-system';
import RegistrationDraft, { RegistrationPhotoRejected } from '../../app/services/registrationDraft';
import { UserService } from '../../app/services/api';
import ApiClient from '../../app/services/api/client';

jest.mock('../../app/services/api', () => ({ UserService: { registerStep2: jest.fn() } }));
jest.mock('../../app/services/api/client', () => ({ __esModule: true, default: { upload: jest.fn() } }));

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

function startWithPhotos() {
  RegistrationDraft.start('phone-a', 'session-a');
  const photos = { citizenshipFront: 'front-uri', citizenshipBack: 'back-uri', photo: 'selfie-uri' };
  Object.entries(photos).forEach(([slot, uri]) => RegistrationDraft.selectPhoto(slot)(uri));
  return photos;
}

const profile = { name: 'Test Citizen', age: 30, email: 'citizen@example.test' };

test('registration sends three readable files through Expo fetch', async () => {
  const images = [
    ['photo', 'user_photo', 'selfie.jpg'],
    ['citizenshipFront', 'citizenship_photo_front', 'front.png'],
    ['citizenshipBack', 'citizenship_photo_back', 'back.jpg'],
  ];
  RegistrationDraft.start('phone-a', 'session-a');
  const append = jest.spyOn(FormData.prototype, 'append');
  try {
    images.forEach(([slot, , name], index) => {
      const file = new File(Paths.cache, name);
      file.create({ overwrite: true });
      file.write(new Uint8Array([index, 42]));
      RegistrationDraft.selectPhoto(slot)(file.uri);
    });
    ApiClient.upload.mockResolvedValueOnce({ message: 'Registered' });
    await RegistrationDraft.submit(profile);
    for (const [index, [, field, name]] of images.entries()) {
      const [, part] = append.mock.calls.find(([key]) => key === field);
      expect(part.name).toBe(name);
      expect(await part.bytes()).toEqual(new Uint8Array([index, 42]));
    }
  } finally {
    append.mockRestore();
  }
});

test.each([
  ['user_photo', 'photo'],
  ['citizenship_photo_front', 'citizenshipFront'],
  ['citizenship_photo_back', 'citizenshipBack'],
])('only clears the photo rejected by the server for %s', async (field, slot) => {
  const photos = startWithPhotos();
  RegistrationDraft.openField('profile.setup', {}).save(profile);
  ApiClient.upload.mockRejectedValueOnce(new Error(field + ' must be a JPEG or PNG image'));

  const failure = RegistrationDraft.submit(profile);
  await expect(failure).rejects.toBeInstanceOf(RegistrationPhotoRejected);
  await expect(failure).rejects.toMatchObject({ slot });
  expect(RegistrationDraft.getPhotos()).toEqual({ ...photos, [slot]: null });
  expect(RegistrationDraft.openField('profile.setup', {}).initial).toEqual(profile);
  await expect(RegistrationDraft.submit(profile)).rejects.toThrow('Photos missing');

  RegistrationDraft.start('phone-a', 'session-renewed');
  expect(RegistrationDraft.getPhotos()).toEqual({ ...photos, [slot]: null });
  RegistrationDraft.selectPhoto(slot)('replacement-uri');
  ApiClient.upload.mockResolvedValueOnce({ message: 'Registered' });
  await expect(RegistrationDraft.submit(profile)).resolves.toEqual({ message: 'Registered' });
});

test('retries a failed upload with the same photos and profile details', async () => {
  const photos = startWithPhotos();
  RegistrationDraft.openField('profile.setup', {}).save(profile);
  ApiClient.upload.mockRejectedValueOnce(new Error('Service unavailable'));
  ApiClient.upload.mockResolvedValueOnce({ message: 'Registered' });

  await expect(RegistrationDraft.submit(profile)).rejects.toThrow('Service unavailable');
  expect(RegistrationDraft.getPhotos()).toEqual(photos);
  expect(RegistrationDraft.openField('profile.setup', {}).initial).toEqual(profile);
  await expect(RegistrationDraft.submit(profile)).resolves.toEqual({ message: 'Registered' });
  expect(UserService.registerStep2).toHaveBeenLastCalledWith({ ...profile, session_id: 'session-a' });
});
