import { activityShine, activityWave } from '../home/activityMotion';

test('idle waves respect the reference peaks, delays, and pre-advanced phases', () => {
  expect(activityWave(0, 3800)).toBe(0);
  expect(activityWave(1900, 3800)).toBe(1);
  expect(activityWave(3800, 3800)).toBe(0);
  expect(activityWave(250, 2600, 300)).toBe(0);
  expect(activityWave(1600, 2600, 300)).toBe(1);
  expect(activityWave(0, 4000, -1300)).toBeGreaterThan(0);
  expect(activityWave(0, 3800, -450)).toBeLessThan(activityWave(0, 3800, -900));
});

test('a report shimmer rests before sweeping and staggers by segment', () => {
  expect(activityShine(1800, 0)).toBe(-1.2);
  expect(activityShine(2000, 0)).toBeGreaterThan(-1.2);
  expect(activityShine(2000, 1)).toBe(-1.2);
  expect(activityShine(2900, 0)).toBeGreaterThan(activityShine(2900, 2));
  expect(activityShine(3400, 0)).toBe(-1.2);
});
