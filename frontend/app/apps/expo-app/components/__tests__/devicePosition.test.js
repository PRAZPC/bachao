import * as Location from 'expo-location';
import {
  clearDevicePosition, getDevicePosition, locationAccuracyContext, recentDevicePosition, refreshDevicePosition,
  rememberDevicePosition,
} from '../../app/services/devicePosition';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getCurrentPositionAsync: jest.fn(),
}));

function reading(latitude, timestamp) {
  return { coords: { latitude, longitude: 85.32, accuracy: 30 }, timestamp };
}

beforeEach(() => {
  clearDevicePosition();
  jest.clearAllMocks();
});

test('concurrent refreshes share one request and an older response cannot displace a live reading', async () => {
  let finish;
  Location.getCurrentPositionAsync.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const timestamp = Date.now();
  const first = refreshDevicePosition();
  expect(refreshDevicePosition()).toBe(first);
  await Promise.resolve();
  const newer = rememberDevicePosition(reading(27.72, timestamp));
  finish(reading(27.71, timestamp - 1000));
  await expect(first).resolves.toBe(newer);
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  expect(recentDevicePosition(20_000)).toBe(newer);
});

test('clearing location prevents an unfinished request from repopulating the cache', async () => {
  let finish;
  Location.getCurrentPositionAsync.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = refreshDevicePosition();
  await Promise.resolve();
  clearDevicePosition();
  finish(reading(27.72, Date.now()));
  await expect(pending).resolves.toBeNull();
  expect(getDevicePosition()).toBeNull();
});


test('the location label uses measured uncertainty and reports missing accuracy without inventing a distance', () => {
  const position = { latitude: 27.72, longitude: 85.32, timestamp: Date.now() };
  expect(locationAccuracyContext({ ...position, accuracyM: 12.4 }, false)).toBe('Current position · ±13 m');
  expect(locationAccuracyContext({ ...position, accuracyM: 100 }, false)).toBe('Approximate · ±100 m');
  expect(locationAccuracyContext({ ...position, accuracyM: null }, true)).toBe('Last known · Accuracy unavailable');
});

test('an explicit refresh upgrades a pending balanced request', async () => {
  let finish;
  const timestamp = Date.now();
  Location.getCurrentPositionAsync
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ coords: { latitude: 27.72, longitude: 85.32, accuracy: 12.4 }, timestamp: timestamp + 1 });
  const balanced = refreshDevicePosition();
  const high = refreshDevicePosition(true);
  await Promise.resolve();
  finish(reading(27.71, timestamp));
  await balanced;
  await expect(high).resolves.toMatchObject({ accuracyM: 12.4 });
  expect(Location.getCurrentPositionAsync.mock.calls.map(([options]) => options.accuracy)).toEqual([
    Location.Accuracy.Balanced, Location.Accuracy.High,
  ]);
});
