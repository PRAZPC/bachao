/**
 * Session helper: decides whether the stored token is still good.
 * The token itself lives in ApiClient (AsyncStorage).
 */
import { API_ENDPOINTS } from '../config/api.config';
import ApiClient from './api/client';

export type SessionStatus =
  | 'valid'       // token exists and the backend accepted it
  | 'none'        // no token stored
  | 'invalid'     // backend rejected it (expired / user gone); token was cleared
  | 'unverified'; // backend unreachable; token kept, treated as signed in

export const Session = {
  async check(): Promise<SessionStatus> {
    const token = await ApiClient.getToken();
    if (!token) return 'none';
    try {
      await ApiClient.get(API_ENDPOINTS.USERS.PROFILE);
      return 'valid';
    } catch (e: any) {
      if (e?.statusCode === 401 || e?.statusCode === 404) {
        await ApiClient.removeToken();
        return 'invalid';
      }
      return 'unverified';
    }
  },

  async logout(): Promise<void> {
    await ApiClient.removeToken();
  },
};

export default Session;
