import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import RegistrationDraft from '../../app/services/registrationDraft';
import { readRegistrationResume, saveRegistrationResume } from '../../app/services/registrationResume';

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'file:///cache/', getInfoAsync: jest.fn() }));
jest.mock('../../app/services/api', () => ({ UserService: {} }));
jest.mock('../../app/services/api/client', () => ({ __esModule: true, default: {} }));

const front = 'file:///cache/ImagePicker/front.jpg';
const removed = 'file:///cache/ImagePicker/removed.png';
const foreign = 'file:///sdcard/documents/identity.png';
const phone = '9800000001';
let saved;

beforeEach(async () => {
  SecureStore.getItemAsync.mockImplementation(async () => saved);
  SecureStore.setItemAsync.mockImplementation(async (_key, value) => { saved = value; });
  SecureStore.deleteItemAsync.mockImplementation(async () => { saved = null; });
  FileSystem.getInfoAsync.mockImplementation(async uri => ({ exists: uri === front, isDirectory: false }));
  RegistrationDraft.clear();
  await readRegistrationResume();
});

function draft(expiresAt = Date.now() + 10000) {
  return {
    phone, expiresAt, photos: { citizenshipFront: front, citizenshipBack: removed, photo: foreign },
    profile: { name: 'Test Citizen', extra: 'private unknown field' },
  };
}

test('a new verification restores only the same phone’s saved fields and photos still in the native cache', async () => {
  await saveRegistrationResume({ ...draft(), sessionId: 'do-not-store-this' });
  expect(saved).not.toContain('do-not-store-this');
  expect(saved).not.toContain(foreign);
  expect(saved).not.toContain('private unknown field');
  expect(RegistrationDraft.getPhotos()).toEqual({ citizenshipFront: null, citizenshipBack: null, photo: null });

  await RegistrationDraft.startVerified(phone, 'new-session', new Date(Date.now() + 20000).toISOString());
  expect(RegistrationDraft.getPhotos()).toEqual({ citizenshipFront: front, citizenshipBack: null, photo: null });
  expect(RegistrationDraft.openField('profile.setup', { name: '', email: '' }).initial).toEqual({
    name: 'Test Citizen', email: '',
  });
});

test('a different verified number never gets the previous identity photos or profile', async () => {
  await saveRegistrationResume(draft());
  await RegistrationDraft.startVerified('9800000002', 'other-session', new Date(Date.now() + 20000).toISOString());
  expect(RegistrationDraft.getPhotos()).toEqual({ citizenshipFront: null, citizenshipBack: null, photo: null });
  expect(RegistrationDraft.openField('profile.setup', { name: '' }).initial).toEqual({ name: '' });
  expect(await readRegistrationResume()).toBeNull();
});

test('expired saved information is removed before an app restart can offer to resume it', async () => {
  saved = JSON.stringify(draft(Date.now() - 1000));
  expect(await readRegistrationResume()).toBeNull();
  expect(saved).toBeNull();
});

test('Expo Go restores native picker photos nested in its encoded experience cache', async () => {
  const expoPhoto = 'file:///cache/ExperienceData/%2540example%252Fbachao/ImagePicker/front.png';
  FileSystem.getInfoAsync.mockResolvedValue({ exists: true, isDirectory: false });
  await saveRegistrationResume({
    ...draft(),
    photos: {
      citizenshipFront: expoPhoto,
      citizenshipBack: 'file:///cache/ExperienceData/../ImagePicker/outside.png',
      photo: 'file:///cache/a%2Fb/ImagePicker/foreign.png',
    },
    profile: {},
  });
  expect((await readRegistrationResume()).photos).toEqual({
    citizenshipFront: expoPhoto,
    citizenshipBack: null,
    photo: null,
  });
  await RegistrationDraft.startVerified(phone, 'new-session', new Date(Date.now() + 20000).toISOString());
  expect(RegistrationDraft.getPhotos().citizenshipFront).toBe(expoPhoto);
});
