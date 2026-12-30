import { Asset } from 'expo-asset';
import { Platform } from 'react-native';

const pending = new Map<number, Promise<string | null>>();
let queue = Promise.resolve();

// Reserve the first download for the first slide on slow development tunnels.
// A stalled download must not block the rest of the carousel or navigation.
export function loadIntroPhoto(source: number): Promise<string | null> {
  if (Platform.OS === 'web') return Promise.resolve(null);
  const existing = pending.get(source);
  if (existing) return existing;
  const task = queue.then(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const asset = Asset.fromModule(source);
      if (asset.localUri) return asset.localUri;
      return await Promise.race([
        asset.downloadAsync().then(file => file.localUri),
        new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 4000); }),
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      pending.delete(source);
    }
  });
  pending.set(source, task);
  queue = task.then(() => undefined);
  return task;
}
