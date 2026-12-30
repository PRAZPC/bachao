import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';

const key = 'bachao.registration.resume.v1';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const profileKeys = ['name', 'age', 'email', 'telephone', 'blood', 'role'] as const;

export type ResumePhotos = { citizenshipFront: string | null; citizenshipBack: string | null; photo: string | null };
export type RegistrationResume = {
  phone: string;
  expiresAt: number;
  photos: ResumePhotos;
  profile: Partial<Record<typeof profileKeys[number], string>>;
};

let writes: Promise<void> = Promise.resolve();

function canStore() {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

// Keep references only to files already created by the native picker in this app's cache.
function pickerPhoto(uri: unknown): string | null {
  const cache = FileSystem.cacheDirectory;
  if (!cache || typeof uri !== 'string' || !uri.startsWith(cache)) return null;
  const relativePath = uri.slice(cache.length);
  // Expo Go can place the picker file under its encoded experience directory.
  // A literal % in that directory is encoded as %25 in the file URI.
  const nativePicker = /^ImagePicker\/[\w-]+\.(?:png|jpe?g)$/i;
  const scopedPicker = /^ExperienceData\/(?!(?:\.|\.\.)\/)(?:[\w.-]|%25[\da-f]{2})+\/ImagePicker\/[\w-]+\.(?:png|jpe?g)$/i;
  return nativePicker.test(relativePath) || scopedPicker.test(relativePath) ? uri : null;
}

function snapshot(input: unknown): RegistrationResume | null {
  if (!input || typeof input !== 'object') return null;
  const data = input as Partial<RegistrationResume>;
  if (typeof data.phone !== 'string' || !/^\d{10}$/.test(data.phone) ||
      typeof data.expiresAt !== 'number' || !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now()) return null;
  const profile: RegistrationResume['profile'] = {};
  for (const key of profileKeys) {
    const value = data.profile?.[key];
    if (typeof value === 'string') profile[key] = value.slice(0, 255);
  }
  return {
    phone: data.phone,
    expiresAt: data.expiresAt,
    photos: {
      citizenshipFront: pickerPhoto(data.photos?.citizenshipFront),
      citizenshipBack: pickerPhoto(data.photos?.citizenshipBack),
      photo: pickerPhoto(data.photos?.photo),
    },
    profile,
  };
}

export function saveRegistrationResume(input: RegistrationResume | null): Promise<void> {
  if (!canStore()) return Promise.resolve();
  const data = snapshot(input);
  const hasDetails = data && (Object.values(data.photos).some(Boolean) ||
    profileKeys.some(key => key !== 'role' && data.profile[key]?.trim()));
  writes = writes.then(async () => {
    if (!await SecureStore.isAvailableAsync()) return;
    if (!data || !hasDetails) {
      await SecureStore.deleteItemAsync(key, options);
      return;
    }
    await SecureStore.setItemAsync(key, JSON.stringify(data), options);
  }).catch(() => {
    // A full or unavailable device store leaves the current in-memory draft usable.
  });
  return writes;
}

export async function readRegistrationResume(): Promise<RegistrationResume | null> {
  if (!canStore()) return null;
  try {
    await writes;
    if (!await SecureStore.isAvailableAsync()) return null;
    const raw = await SecureStore.getItemAsync(key, options);
    if (!raw) return null;
    const state = snapshot(JSON.parse(raw));
    if (state) return state;
    await saveRegistrationResume(null);
  } catch {
    // The verification flow remains available when local recovery cannot be read.
  }
  return null;
}

export async function existingPickerPhotos(photos: ResumePhotos): Promise<ResumePhotos> {
  async function exists(uri: string | null) {
    const safeUri = pickerPhoto(uri);
    if (!safeUri) return null;
    try {
      const info = await FileSystem.getInfoAsync(safeUri);
      return info.exists && !info.isDirectory ? safeUri : null;
    } catch {
      return null;
    }
  }
  const [citizenshipFront, citizenshipBack, photo] = await Promise.all([
    exists(photos.citizenshipFront), exists(photos.citizenshipBack), exists(photos.photo),
  ]);
  return { citizenshipFront, citizenshipBack, photo };
}
