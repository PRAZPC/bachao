// Fetches the signed-in user's own photos (GET /users/profile/photo/{kind}).
// ApiClient only reads JSON, so this sends the Bearer token itself and returns
// something an <Image> can show: a blob URL on web, a cache file on native.
// The caller must call release() when the picture is no longer on screen.
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

import { API_CONFIG } from '../config/api.config';
import { ApiClient } from './api/client';

export type PhotoKind = 'photo' | 'citizenship_front' | 'citizenship_back';

export interface OwnPhoto {
  uri: string;
  release: () => void;
}

export class PhotoError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'PhotoError';
  }
}

export interface PhotoDeps {
  fetchFn: (url: string, init: { headers: Record<string, string> }) => Promise<Response>;
  getToken: () => Promise<string | null>;
  baseUrl: string;
  platform: 'web' | 'native';
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

function readPhotoBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the photo'));
    reader.onload = () => {
      const result = reader.result;
      const marker = ';base64,';
      const offset = typeof result === 'string' ? result.indexOf(marker) : -1;
      if (typeof result !== 'string' || offset < 0) {
        reject(new Error('Could not encode the photo'));
        return;
      }
      resolve(result.slice(offset + marker.length));
    };
    reader.readAsDataURL(blob);
  });
}

export function defaultPhotoDeps(): PhotoDeps {
  return {
    fetchFn: async (url, init) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT);
      try {
        return await fetch(url, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    },
    getToken: () => ApiClient.getToken(),
    baseUrl: API_CONFIG.FULL_URL,
    platform: Platform.OS === 'web' ? 'web' : 'native',
  };
}

/**
 * Resolves with the picture, or null when the user has no such photo (404).
 * Throws PhotoError for everything else (no token, network error, other HTTP
 * errors, or a file that is not a jpg or png).
 */
export async function fetchOwnPhoto(
  kind: PhotoKind,
  userId: number,
  deps: PhotoDeps = defaultPhotoDeps(),
): Promise<OwnPhoto | null> {
  const token = await deps.getToken();
  if (!token) throw new PhotoError('Not signed in', 401);

  let response: Response;
  try {
    response = await deps.fetchFn(`${deps.baseUrl}/users/profile/photo/${kind}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e: any) {
    throw new PhotoError(e?.message || 'Network request failed', 0);
  }

  if (response.status === 404) return null;
  if (!response.ok) throw new PhotoError(`HTTP error ${response.status}`, response.status);

  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const ext = EXTENSIONS[type];
  if (!ext) throw new PhotoError('Unsupported image type', 415);

  if (deps.platform === 'web') {
    const blob = await response.blob();
    const url: string = (URL as any).createObjectURL(blob);
    return {
      uri: url,
      release: () => {
        try {
          (URL as any).revokeObjectURL(url);
        } catch {
          // Nothing to do: the browser frees it when the page closes.
        }
      },
    };
  }

  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new PhotoError('Photo cache is unavailable', 0);
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const uri = `${cache}own-photo-${userId}-${kind}-${nonce}.${ext}`;
  const release = () => {
    void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  };
  try {
    const base64 = await readPhotoBase64(await response.blob());
    await FileSystem.writeAsStringAsync(uri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch (error) {
    release();
    throw new PhotoError(error instanceof Error ? error.message : 'Could not store the photo', 0);
  }
  return { uri, release };
}
