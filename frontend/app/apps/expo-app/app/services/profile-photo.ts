// Fetches the signed-in user's own photos (GET /users/profile/photo/{kind}).
// ApiClient only reads JSON, so this sends the Bearer token itself and returns
// something an <Image> can show: a blob URL on web, a cache file on native.
// The caller must call release() when the picture is no longer on screen.
import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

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

  const bytes = new Uint8Array(await response.arrayBuffer());
  const file = new File(Paths.cache, `own-photo-${userId}-${kind}.${ext}`);
  try {
    if (file.exists) file.delete();
    file.create();
    file.write(bytes);
  } catch (e: any) {
    throw new PhotoError(e?.message || 'Could not store the photo', 0);
  }
  return {
    uri: file.uri,
    release: () => {
      try {
        file.delete();
      } catch {
        // Nothing to do: the cache folder may be emptied by the system.
      }
    },
  };
}
