import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export async function appendImage(
  form: FormData,
  field: string,
  uri: string,
  name: string,
  mimeType?: string,
): Promise<void> {
  if (Platform.OS !== 'web') {
    // Expo fetch reads the file bytes when it builds the multipart request.
    // A plain { uri, name, type } fails before the request reaches the server.
    form.append(field, new File(uri));
    return;
  }

  const blob = await (await fetch(uri)).blob();
  form.append(field, mimeType && mimeType !== blob.type ? blob.slice(0, blob.size, mimeType) : blob, name);
}
