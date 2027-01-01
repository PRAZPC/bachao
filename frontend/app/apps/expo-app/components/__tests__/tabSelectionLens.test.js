import { tabAtPoint } from '../home/TabSelectionLens';

test('a lifted lens can select tabs above the bar before release', () => {
  expect(tabAtPoint(10, 20, 80, 4)).toBe(0);
  expect(tabAtPoint(161, -38, 80, 4)).toBe(2);
  expect(tabAtPoint(302, -60, 80, 4)).toBe(3);
});

test('releasing outside the navigation region cancels selection', () => {
  expect(tabAtPoint(320, 25, 80, 4)).toBe(-1);
  expect(tabAtPoint(-3, 25, 80, 4)).toBe(-1);
  expect(tabAtPoint(10, -101, 80, 4)).toBe(-1);
  expect(tabAtPoint(10, 85, 80, 4)).toBe(-1);
});

test('guest navigation divides the bar into three tabs', () => {
  expect(tabAtPoint(239, 30, 80, 3)).toBe(2);
  expect(tabAtPoint(240, 30, 80, 3)).toBe(-1);
  expect(tabAtPoint(0, 30, 0, 3)).toBe(-1);
});
