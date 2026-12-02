/**
 * Session helper: decides whether the stored token is still good.
 * The token itself lives in ApiClient (AsyncStorage).
 */
import { API_ENDPOINTS } from '../config/api.config';
import { router } from 'expo-router';
import ApiClient from './api/client';

export type SessionStatus =
  | 'valid'       // token exists and the backend accepted it
  | 'none'        // no token stored
  | 'invalid'     // backend rejected it (expired / user gone); token was cleared
  | 'unverified'; // backend unreachable; token kept, treated as signed in

// True while Session.check() runs; it handles its own 401, so the global handler stays quiet.
let checking = false;
let redirecting = false;

export const Session = {
  async check(): Promise<SessionStatus> {
    const token = await ApiClient.getToken();
    if (!token) return 'none';
    checking = true;
    try {
      await ApiClient.get(API_ENDPOINTS.USERS.PROFILE);
      return 'valid';
    } catch (e: any) {
      if (e?.statusCode === 401 || e?.statusCode === 404) {
        await ApiClient.removeToken();
        return 'invalid';
      }
      return 'unverified';
    } finally {
      checking = false;
    }
  },

  async logout(): Promise<void> {
    await ApiClient.removeToken();
  },
};

// Any signed-in request that gets a 401 clears the token and sends the user to sign-up.
ApiClient.setUnauthorizedHandler(async () => {
  if (checking || redirecting) return;
  redirecting = true;
  try {
    await ApiClient.removeToken();
    router.replace('/(auth)/sign-up');
  } finally {
    setTimeout(() => { redirecting = false; }, 1000);
  }
});

export default Session;
