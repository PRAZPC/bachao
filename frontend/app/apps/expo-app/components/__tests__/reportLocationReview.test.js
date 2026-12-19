import * as Location from 'expo-location';
import { clearDevicePosition, rememberDevicePosition } from '../../app/services/devicePosition';
import { LocationService, needsLocationReview } from '../../app/services/locationService';

jest.mock('@react-native-async-storage/async-storage', () => ({ setItem: jest.fn() }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

afterEach(clearDevicePosition);

const reviewed = { kind: 'fresh', latitude: 27.67, longitude: 85.36, accuracyM: 22, timestamp: 1000 };

test('a substantially different position must be reviewed before the report goes out', () => {
  expect(needsLocationReview(reviewed, { ...reviewed, latitude: 27.674 })).toBe(true);
  expect(needsLocationReview(reviewed, { ...reviewed, latitude: 27.67003, timestamp: 2000 })).toBe(false);
});

test('review stops for a last-known fallback or a move, and allows a fresh fix at the reviewed place', () => {
  const lastKnown = { ...reviewed, kind: 'last_known' };
  expect(needsLocationReview(reviewed, lastKnown)).toBe(true);
  expect(needsLocationReview(lastKnown, reviewed)).toBe(false);
  expect(needsLocationReview(lastKnown, { ...reviewed, latitude: 27.674 })).toBe(true);
});

test('imprecise readings cannot hide a move of more than 100 metres', () => {
  const imprecise = { ...reviewed, accuracyM: 500 };
  expect(needsLocationReview(imprecise, { ...imprecise, latitude: 27.671 })).toBe(true);
});


test('confirmation refreshes a reading outside its age limit', async () => {
  rememberDevicePosition({ timestamp: Date.now() - 10_000, coords: { latitude: 27.67, longitude: 85.36 } });
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getCurrentPositionAsync.mockResolvedValue({
    timestamp: Date.now(),
    coords: { latitude: 27.688, longitude: 85.369, accuracy: 18 },
  });

  await expect(LocationService.getLocationForSOS(false, 5000)).resolves.toMatchObject({
    kind: 'fresh', latitude: 27.688, longitude: 85.369, accuracyM: 18,
  });
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
});
