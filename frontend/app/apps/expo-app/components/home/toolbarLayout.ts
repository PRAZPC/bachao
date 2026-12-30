export const mapButtonSize = 44;
export const firstMapButtonOffset = 58;
export const secondMapButtonOffset = 114;

export function toolbarLayout(height: number, safeTop: number, bottom: number, requestedHeight: number, editing: boolean) {
  const regularTop = Math.max(58, safeTop + 12);
  const available = height - bottom;
  const buttonSpace = mapButtonSize + 8;
  const compact = available - regularTop - requestedHeight < secondMapButtonOffset + buttonSpace;
  const top = compact ? Math.max(24, safeTop + 12) : regularTop;
  // A tall drawer can scroll. Its header must stay below both map controls.
  const reserved = editing ? 76 : (compact ? firstMapButtonOffset : secondMapButtonOffset) + buttonSpace;
  const sheetHeight = Math.min(requestedHeight, Math.max(0, available - top - reserved));
  return { top, compact, sheetHeight };
}
