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

export type SmsHandoffDetails = { packet: string; state: 'opened' | 'reported-sent' | 'unsent' };

function decodeHandoff(raw: string | null): SmsHandoffDetails | null {
  if (!raw) return null;
  if (!raw.startsWith('{')) return { packet: raw, state: 'opened' };
  const value = JSON.parse(raw) as Partial<SmsHandoffDetails>;
  return typeof value.packet === 'string' && value.packet &&
    (value.state === 'opened' || value.state === 'reported-sent' || value.state === 'unsent')
    ? { packet: value.packet, state: value.state } : null;
}

let mutations: Promise<void> = Promise.resolve();

async function changeHandoff(packet: string, state: SmsHandoffDetails['state'], replace: boolean) {
  try {
    const key = await accountKey();
    if (!key) return;
    const update = mutations.then(async () => {
      if ((await accountKey()) !== key) return;
      if (!replace && decodeHandoff(await AsyncStorage.getItem(key))?.packet !== packet) return;
      if ((await accountKey()) === key) await AsyncStorage.setItem(key, JSON.stringify({ packet, state }));
    });
    mutations = update.catch(() => {});
    await mutations;
  } catch {
    // Local recovery is optional. Continue opening Messages or copying the packet.
  }
}

export function rememberSmsHandoff(packet: string) {
  return changeHandoff(packet, 'opened', true);
}

export function updateSmsHandoff(packet: string, state: 'reported-sent' | 'unsent') {
  return changeHandoff(packet, state, false);
}

export async function readSmsHandoffDetails(): Promise<SmsHandoffDetails | null> {
  try {
    const key = await accountKey();
    if (!key) return null;
    await mutations;
    const saved = decodeHandoff(await AsyncStorage.getItem(key));
    return (await accountKey()) === key && saved?.state !== 'unsent' ? saved : null;
  } catch {
    return null;
  }
}

export async function readSmsHandoff(): Promise<string | null> {
  return (await readSmsHandoffDetails())?.packet ?? null;
}
