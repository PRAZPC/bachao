import { firstMapButtonOffset, mapButtonSize, secondMapButtonOffset, toolbarLayout } from '../home/toolbarLayout';

test.each([
  [568, 20, 96, 438], [667, 20, 96, 438], [812, 44, 116, 510], [852, 59, 116, 640],
])('the drawer leaves both map controls tappable at height %i', (height, inset, bottom, requested) => {
  const { top, compact, sheetHeight } = toolbarLayout(height, inset, bottom, requested, false);
  const lastButton = compact ? firstMapButtonOffset : secondMapButtonOffset;
  expect(top).toBeGreaterThanOrEqual(inset + 12);
  expect(height - bottom - sheetHeight).toBeGreaterThanOrEqual(top + lastButton + mapButtonSize + 8);
  expect(sheetHeight).toBeGreaterThan(0);
  expect(sheetHeight).toBeLessThanOrEqual(requested);
});

test('a full-height phone keeps stacked controls and the original drawer', () => {
  expect(toolbarLayout(812, 44, 116, 438, false)).toEqual({ top: 58, compact: false, sheetHeight: 438 });
});
