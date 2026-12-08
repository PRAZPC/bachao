import AsyncStorage from '@react-native-async-storage/async-storage';
import ApiClient from './api/client';

// The subject selects a local storage slot. The receipt endpoint verifies ownership.
async function accountKey(): Promise<string | null> {
  const token = await ApiClient.getToken();
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  const encoded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=');
  const { sub } = JSON.parse(atob(padded));
  return typeof sub === 'string' && sub.length > 0
    ? `bachao:sms-handoff:v1:${encodeURIComponent(sub)}`
    : null;
}

export async function rememberSmsHandoff(packet: string): Promise<void> {
  try {
    const key = await accountKey();
    if (key) await AsyncStorage.setItem(key, packet);
  } catch {
    // Local recovery is optional. Continue opening Messages or copying the packet.
  }
}

export async function readSmsHandoff(): Promise<string | null> {
  try {
    const key = await accountKey();
    if (!key) return null;
    const packet = await AsyncStorage.getItem(key);
    return (await accountKey()) === key ? packet : null;
  } catch {
    return null;
  }
}
