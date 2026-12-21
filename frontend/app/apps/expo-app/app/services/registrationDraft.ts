/**
 * Registration draft
 * Holds the in-progress sign-up (phone, session id, photos) in memory while the
 * user moves through the screens, then sends steps 2 and 3 to the backend.
 */
import { Platform } from 'react-native';

import { API_ENDPOINTS } from '../config/api.config';
import { UserService } from './api';
import ApiClient from './api/client';
import { existingPickerPhotos, readRegistrationResume, saveRegistrationResume, type RegistrationResume } from './registrationResume';
import type { RegisterStep3Response } from './api/types';

type Draft = {
  fields: Map<string, unknown> | null;
  phone: string;
  sessionId: string;
  expiresAt: number;
  citizenshipFrontUri: string | null;
  citizenshipBackUri: string | null;
  userPhotoUri: string | null;
};

const photoFields = {
  user_photo: { key: 'photo', uri: 'userPhotoUri' },
  citizenship_photo_front: { key: 'citizenshipFront', uri: 'citizenshipFrontUri' },
  citizenship_photo_back: { key: 'citizenshipBack', uri: 'citizenshipBackUri' },
} as const;

type PhotoField = typeof photoFields[keyof typeof photoFields];

export class RegistrationPhotoRejected extends Error {
  constructor(public readonly slot: PhotoField['key']) {
    super('Choose a JPEG or PNG image.');
  }
}

const emptyDraft: Draft = {
  fields: null,
  phone: '',
  sessionId: '',
  expiresAt: 0,
  citizenshipFrontUri: null,
  citizenshipBackUri: null,
  userPhotoUri: null,
};

let draft = { ...emptyDraft };

function documentPhotos() {
  return {
    citizenshipFront: draft.citizenshipFrontUri,
    citizenshipBack: draft.citizenshipBackUri,
    photo: draft.userPhotoUri,
  };
}

function persistDraft() {
  if (!draft.expiresAt || !draft.phone) return;
  void saveRegistrationResume({
    phone: draft.phone,
    expiresAt: draft.expiresAt,
    photos: documentPhotos(),
    profile: (draft.fields?.get('profile.setup') ?? {}) as RegistrationResume['profile'],
  });
}

export async function appendImage(
  form: FormData,
  field: string,
  uri: string,
  name: string,
): Promise<void> {
  if (Platform.OS === 'web') {
    // On web the picker gives a blob/data URL; the form needs a real Blob.
    const blob = await (await fetch(uri)).blob();
    form.append(field, blob, name);
  } else {
    const type = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    form.append(field, { uri, name, type } as any);
  }
}

const RegistrationDraft = {
  start(phone: string, sessionId: string, expiresAt = 0) {
    const previous = phone && draft.phone === phone ? draft : emptyDraft;
    draft = { ...previous, phone, sessionId, expiresAt, fields: new Map(previous.fields) };
  },

  async startVerified(phone: string, sessionId: string, expiry?: string) {
    const previous = draft;
    const saved = await readRegistrationResume();
    const photos = saved?.phone === phone ? await existingPickerPhotos(saved.photos) : null;
    if (draft !== previous) return;
    RegistrationDraft.start(phone, sessionId, Date.parse(expiry ?? '') || 0);
    if (saved?.phone === phone && photos && saved.expiresAt > Date.now()) {
      draft.citizenshipFrontUri ??= photos.citizenshipFront;
      draft.citizenshipBackUri ??= photos.citizenshipBack;
      draft.userPhotoUri ??= photos.photo;
      if (!draft.fields?.has('profile.setup')) draft.fields?.set('profile.setup', saved.profile);
    }
    if (draft.expiresAt) persistDraft();
    else void saveRegistrationResume(null);
  },

  clear() {
    draft = { ...emptyDraft };
    void saveRegistrationResume(null);
  },

  getPhotos: documentPhotos,

  // A mounted form can write only to the registration that opened it.
  openField<T>(key: string, initial: T) {
    const owner = draft;
    const saved = owner.fields?.get(key);
    const restored = key === 'profile.setup' && saved ? { ...initial, ...saved as Partial<T> } : saved;
    return {
      initial: restored === undefined ? initial : restored as T,
      save(value: T) {
        if (owner !== draft || !owner.sessionId) return;
        owner.fields?.set(key, value);
        if (key === 'profile.setup') persistDraft();
      },
    };
  },

  // Bind a picker result to the draft that opened the native picker.
  selectPhoto(field: keyof ReturnType<typeof documentPhotos>) {
    const owner = draft;
    return (uri: string) => {
      if (!owner.sessionId || owner !== draft) return null;
      const keys = {
        citizenshipFront: 'citizenshipFrontUri',
        citizenshipBack: 'citizenshipBackUri',
        photo: 'userPhotoUri',
      } as const;
      owner[keys[field]] = uri;
      persistDraft();
      return documentPhotos();
    };
  },

  setPhotos(photos: {
    citizenshipFront: string | null;
    citizenshipBack: string | null;
    userPhoto: string | null;
  }) {
    draft.citizenshipFrontUri = photos.citizenshipFront;
    draft.citizenshipBackUri = photos.citizenshipBack;
    draft.userPhotoUri = photos.userPhoto;
    persistDraft();
  },

  getPhone() {
    return draft.phone;
  },

  expireSession() {
    draft = { ...draft, sessionId: '', expiresAt: 0 };
    void saveRegistrationResume(null);
  },

  hasSession() {
    return !!draft.sessionId;
  },

  async submit(profile: {
    name: string;
    age: number;
    email: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    bloodGroup?: string;
  }) {
    const submitting = draft;
    if (!submitting.sessionId) {
      throw new Error('Registration session missing. Please start again from the phone screen.');
    }
    const photos = documentPhotos();
    if (!photos.citizenshipFront || !photos.citizenshipBack || !photos.photo) {
      throw new Error('Photos missing. Please go back and upload your documents.');
    }

    await UserService.registerStep2({
      session_id: submitting.sessionId,
      name: profile.name,
      age: profile.age,
      email: profile.email,
    });

    const form = new FormData();
    form.append('session_id', submitting.sessionId);
    await appendImage(form, 'user_photo', photos.photo, 'user_photo.jpg');
    if (profile.emergencyContactName) form.append('emergency_contact_name', profile.emergencyContactName);
    if (profile.emergencyContactPhone) form.append('emergency_contact_phone', profile.emergencyContactPhone);
    if (profile.bloodGroup) form.append('blood_group', profile.bloodGroup);
    await appendImage(form, 'citizenship_photo_front', photos.citizenshipFront, 'citizenship_front.jpg');
    await appendImage(form, 'citizenship_photo_back', photos.citizenshipBack, 'citizenship_back.jpg');

    let result: RegisterStep3Response;
    try {
      result = await ApiClient.upload<RegisterStep3Response>(API_ENDPOINTS.USERS.REGISTER_STEP3, form);
    } catch (error) {
      const field = error instanceof Error
        ? /^(user_photo|citizenship_photo_front|citizenship_photo_back) must be a JPEG or PNG image$/.exec(error.message)?.[1]
        : undefined;
      if (!field || submitting !== draft) throw error;
      const photo = photoFields[field as keyof typeof photoFields];
      if (submitting[photo.uri] !== photos[photo.key]) throw error;
      submitting[photo.uri] = null;
      persistDraft();
      throw new RegistrationPhotoRejected(photo.key);
    }
    if (result.access_token) {
      await ApiClient.setToken(result.access_token);
    }
    if (draft === submitting) RegistrationDraft.clear();
    return result;
  },
};

export default RegistrationDraft;
