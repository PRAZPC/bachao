/**
 * Registration draft
 * Holds the in-progress sign-up (phone, session id, photos) in memory while the
 * user moves through the screens, then sends steps 2 and 3 to the backend.
 */
import { Platform } from 'react-native';

import { API_ENDPOINTS } from '../config/api.config';
import { UserService } from './api';
import ApiClient from './api/client';
import type { RegisterStep3Response } from './api/types';

type Draft = {
  fields: Map<string, unknown> | null;
  phone: string;
  sessionId: string;
  citizenshipFrontUri: string | null;
  citizenshipBackUri: string | null;
  userPhotoUri: string | null;
};

const emptyDraft: Draft = {
  fields: null,
  phone: '',
  sessionId: '',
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
  start(phone: string, sessionId: string) {
    const previous = phone && draft.phone === phone ? draft : emptyDraft;
    draft = { ...previous, phone, sessionId, fields: new Map(previous.fields) };
  },

  clear() {
    draft = { ...emptyDraft };
  },

  getPhotos: documentPhotos,

  // A mounted form can write only to the registration that opened it.
  openField<T>(key: string, initial: T) {
    const owner = draft;
    return {
      initial: owner.fields?.has(key) ? owner.fields.get(key) as T : initial,
      save(value: T) {
        if (owner === draft && owner.sessionId) owner.fields?.set(key, value);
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
  },

  getPhone() {
    return draft.phone;
  },

  expireSession() {
    draft = { ...draft, sessionId: '' };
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
    if (!submitting.citizenshipFrontUri || !submitting.citizenshipBackUri || !submitting.userPhotoUri) {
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
    await appendImage(form, 'user_photo', submitting.userPhotoUri, 'user_photo.jpg');
    if (profile.emergencyContactName) form.append('emergency_contact_name', profile.emergencyContactName);
    if (profile.emergencyContactPhone) form.append('emergency_contact_phone', profile.emergencyContactPhone);
    if (profile.bloodGroup) form.append('blood_group', profile.bloodGroup);
    await appendImage(form, 'citizenship_photo_front', submitting.citizenshipFrontUri, 'citizenship_front.jpg');
    await appendImage(form, 'citizenship_photo_back', submitting.citizenshipBackUri, 'citizenship_back.jpg');

    const result = await ApiClient.upload<RegisterStep3Response>(
      API_ENDPOINTS.USERS.REGISTER_STEP3,
      form,
    );
    if (result.access_token) {
      await ApiClient.setToken(result.access_token);
    }
    if (draft === submitting) RegistrationDraft.clear();
    return result;
  },
};

export default RegistrationDraft;
