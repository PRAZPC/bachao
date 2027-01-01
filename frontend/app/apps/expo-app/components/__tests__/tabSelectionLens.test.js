import { act, renderHook } from '@testing-library/react-native';
import { tabAtPoint, useTabLens } from '../home/TabSelectionLens';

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


test.each([0, 1])('gesture %i places the indicator before revealing it on release', gestureIndex => {
  const commit = jest.fn();
  let ownerWhenLanded;
  const land = jest.fn(() => { ownerWhenLanded = result.current.owner.value; });
  const { result } = renderHook(() => useTabLens(80, 4, true, true, land, commit));
  const { handlers } = result.current.gesture.toGestureArray()[gestureIndex];

  act(() => {
    handlers.onStart({ x: 40, y: 30 });
    handlers.onEnd({ x: 200, y: 30 }, true);
    handlers.onFinalize({ x: 200, y: 30 }, true);
  });

  expect(land).toHaveBeenCalledTimes(1);
  expect(land).toHaveBeenCalledWith(2);
  expect(ownerWhenLanded).not.toBe(0);
  expect(result.current.owner.value).toBe(0);
});
