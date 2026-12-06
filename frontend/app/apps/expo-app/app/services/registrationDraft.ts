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
  phone: string;
  sessionId: string;
  citizenshipFrontUri: string | null;
  citizenshipBackUri: string | null;
  userPhotoUri: string | null;
};

const draft: Draft = {
  phone: '',
  sessionId: '',
  citizenshipFrontUri: null,
  citizenshipBackUri: null,
  userPhotoUri: null,
};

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
    draft.phone = phone;
    draft.sessionId = sessionId;
    draft.citizenshipFrontUri = null;
    draft.citizenshipBackUri = null;
    draft.userPhotoUri = null;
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
    if (!draft.sessionId) {
      throw new Error('Registration session missing. Please start again from the phone screen.');
    }
    if (!draft.citizenshipFrontUri || !draft.citizenshipBackUri || !draft.userPhotoUri) {
      throw new Error('Photos missing. Please go back and upload your documents.');
    }

    await UserService.registerStep2({
      session_id: draft.sessionId,
      name: profile.name,
      age: profile.age,
      email: profile.email,
    });

    const form = new FormData();
    form.append('session_id', draft.sessionId);
    await appendImage(form, 'user_photo', draft.userPhotoUri, 'user_photo.jpg');
    if (profile.emergencyContactName) form.append('emergency_contact_name', profile.emergencyContactName);
    if (profile.emergencyContactPhone) form.append('emergency_contact_phone', profile.emergencyContactPhone);
    if (profile.bloodGroup) form.append('blood_group', profile.bloodGroup);
    await appendImage(form, 'citizenship_photo_front', draft.citizenshipFrontUri, 'citizenship_front.jpg');
    await appendImage(form, 'citizenship_photo_back', draft.citizenshipBackUri, 'citizenship_back.jpg');

    const result = await ApiClient.upload<RegisterStep3Response>(
      API_ENDPOINTS.USERS.REGISTER_STEP3,
      form,
    );
    if (result.access_token) {
      await ApiClient.setToken(result.access_token);
    }
    draft.sessionId = '';
    return result;
  },
};

export default RegistrationDraft;
