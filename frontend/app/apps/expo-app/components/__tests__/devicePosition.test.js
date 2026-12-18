import * as Location from 'expo-location';
import {
  clearDevicePosition, getDevicePosition, recentDevicePosition, refreshDevicePosition,
  rememberDevicePosition,
} from '../../app/services/devicePosition';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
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
