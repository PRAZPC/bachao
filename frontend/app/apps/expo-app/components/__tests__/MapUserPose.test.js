import React from 'react';
import { act, create } from 'react-test-renderer';
import * as Location from 'expo-location';
import { useMapUserPose } from '../useMapUserPose';

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
  watchHeadingAsync: jest.fn(),
}));

function Map({ onPose, positioned = false }) {
  useMapUserPose(onPose, true, positioned);
  return null;
}

afterEach(() => {
  mockFocused = true;
  jest.clearAllMocks();
});

test('the compass follows the live fix and releases both watches when the map loses focus', async () => {
  const onPose = jest.fn();
  const stopPosition = jest.fn();
  const stopHeading = jest.fn();
  let position;
  let heading;
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false })
    .mockResolvedValueOnce({ granted: true });
  Location.watchPositionAsync.mockImplementation(async (_options, callback) => {
    position = callback;
    return { remove: stopPosition };
  });
  Location.watchHeadingAsync.mockImplementation(async callback => {
    heading = callback;
    return { remove: stopHeading };
  });

  let tree;
  try {
    await act(async () => { tree = create(<Map onPose={onPose} />); });
    expect(Location.watchPositionAsync).not.toHaveBeenCalled();
    await act(async () => tree.update(<Map onPose={onPose} positioned />));

    const fix = { timestamp: Date.now(), coords: { latitude: 27.68, longitude: 85.37 } };
    act(() => position(fix));
    expect(onPose).toHaveBeenLastCalledWith({ point: { lat: 27.68, lng: 85.37 }, heading: null });
    act(() => heading({ trueHeading: -1, magHeading: 270, accuracy: 2 }));
    expect(onPose).toHaveBeenLastCalledWith({ point: { lat: 27.68, lng: 85.37 }, heading: 270 });
    act(() => heading({ trueHeading: 10, magHeading: 8, accuracy: 0 }));
    expect(onPose).toHaveBeenLastCalledWith({ point: { lat: 27.68, lng: 85.37 }, heading: null });

    // Directions can clear and then replace its route origin while the phone stays on the map.
    await act(async () => tree.update(<Map onPose={onPose} />));
    await act(async () => tree.update(<Map onPose={onPose} positioned />));
    expect(Location.watchPositionAsync).toHaveBeenCalledTimes(1);
    expect(Location.watchHeadingAsync).toHaveBeenCalledTimes(1);
    expect(stopPosition).not.toHaveBeenCalled();
    expect(stopHeading).not.toHaveBeenCalled();

    mockFocused = false;
    await act(async () => tree.update(<Map onPose={onPose} positioned />));
    expect(stopHeading).toHaveBeenCalledTimes(1);
    expect(stopPosition).toHaveBeenCalledTimes(1);
    expect(onPose).toHaveBeenLastCalledWith(null);
    act(() => position(fix));
    expect(onPose).toHaveBeenLastCalledWith(null);
  } finally {
    if (tree) act(() => tree.unmount());
  }
});
