// Keep room for two heading lines, three lines of copy, the dots and the action.
// The scroll view still accommodates larger accessibility text.
export function introLayout(width: number, height: number, insetTop: number, insetBottom: number) {
  const top = Math.max(92, insetTop + 50);
  const bottom = Math.max(36, insetBottom + 12);
  const copy = 22 + 2 * 42 + 14 + 3 * 21;
  const footer = 32 + 6 + 18 + 58;
  const available = height - top - bottom - copy - footer;
  return {
    top, bottom,
    pageWidth: Math.min(width, 440),
    imageHeight: Math.max(180, Math.min(360, Math.round(height * 0.427), available)),
  };
}

export function signInHeaderHeight(height: number, top: number) {
  return Math.max(top + 150, Math.min(250, height - 410));
}
