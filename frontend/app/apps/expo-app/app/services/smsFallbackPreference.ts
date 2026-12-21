import AsyncStorage from '@react-native-async-storage/async-storage';

const key = 'bachao.device.sms-fallback';

export async function smsFallbackEnabled() {
  const value = await AsyncStorage.getItem(key).catch(() => null);
  return value !== 'off';
}

export async function setSmsFallbackEnabled(enabled: boolean) {
  await AsyncStorage.setItem(key, enabled ? 'on' : 'off');
}
