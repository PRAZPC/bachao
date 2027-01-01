import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const ambulance = require('../../assets/images/home/vehicle-ambulance-top.webp');
let pendingAmbulance: Promise<string> | undefined;

export function loadMapAmbulance(): Promise<string> {
  pendingAmbulance ??= load().catch(error => {
    pendingAmbulance = undefined;
    throw error;
  });
  return pendingAmbulance;
}

async function load(): Promise<string> {
  const asset = Asset.fromModule(ambulance);
  if (Platform.OS === 'web') return new URL(asset.uri, window.location.href).href;
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error('Bundled ambulance image is unavailable');
  const encoded = await FileSystem.readAsStringAsync(asset.localUri, { encoding: FileSystem.EncodingType.Base64 });
  return 'data:image/webp;base64,' + encoded;
}
