import { useEffect, useState } from 'react';
import { fetchOwnPhoto, type PhotoKind } from '../../app/services/profile-photo';

type PhotoState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ready'; uri: string; onError: () => void };

// Loads one of the signed-in user's own photos and frees it again when the screen goes away.
export function useOwnPhoto(kind: PhotoKind, userId: number | undefined, attempt = 0): PhotoState {
  const selection = kind + ':' + String(userId);
  const [state, setState] = useState<{ selection: string; photo: PhotoState } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const held: { release: (() => void) | null } = { release: null };
    if (userId === undefined) return;
    const update = (photo: PhotoState) => setState({ selection, photo });
    update({ status: 'loading' });
    fetchOwnPhoto(kind, userId)
      .then((photo) => {
        if (!photo) {
          if (!cancelled) update({ status: 'none' });
          return;
        }
        if (cancelled) {
          photo.release();
          return;
        }
        held.release = photo.release;
        update({
          status: 'ready',
          uri: photo.uri,
          onError: () => {
            if (!cancelled) update({ status: 'error' });
          },
        });
      })
      .catch(() => {
        if (!cancelled) update({ status: 'error' });
      });
    return () => {
      cancelled = true;
      if (held.release) held.release();
    };
  }, [attempt, kind, selection, userId]);
  if (userId === undefined) return { status: 'none' };
  return state?.selection === selection ? state.photo : { status: 'loading' };
}
