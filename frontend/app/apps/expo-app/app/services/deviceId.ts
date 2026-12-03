/**
 * Device id: a random id created once and kept in AsyncStorage.
 * It is sent with every online SOS so reports from one phone can be told apart.
 * It never throws: if storage fails the id lives in memory for this run, so an
 * emergency report is never blocked by it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEVICE_ID_KEY = 'bachao_device_id';

let cachedId: string | null = null;

function randomPart(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export async function getDeviceId(): Promise<string> {
  if (cachedId) return cachedId;

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored) {
      cachedId = stored;
      return stored;
    }
  } catch {
    // fall through and make a new id
  }

  const id = `dev-${Date.now().toString(36)}-${randomPart(12)}`;
  cachedId = id;
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    // keep the in-memory id
  }
  return id;
}
