/**
 * The server refuses photos over 5 MB. Checking on the device gives the answer at once.
 */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function photoSizeError(fileSize?: number | null): string | null {
  if (typeof fileSize === 'number' && fileSize > MAX_PHOTO_BYTES) {
    return 'Photo must be 5 MB or smaller.';
  }
  return null;
}
