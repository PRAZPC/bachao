import React from 'react';
import { act, create } from 'react-test-renderer';
import { AppState, Linking, Pressable } from 'react-native';
import * as Location from 'expo-location';
import { clearDevicePosition, rememberDevicePosition } from '../../app/services/devicePosition';
import { LocationService } from '../../app/services/locationService';
import { ServiceDirections } from '../services/ServiceDirections';
import { getServiceRoute } from '../services/serviceDirections';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../../app/hooks/useNetworkStatus', () => ({ useNetworkStatus: () => ({ canReachInternet: true, isChecking: false }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('expo-router', () => ({ useFocusEffect: effect => require('react').useEffect(effect, [effect]) }));
jest.mock('../../app/services/locationService', () => {
  const actual = jest.requireActual('../../app/services/locationService');
  return { ...actual, LocationService: {
    calculateDistance: actual.LocationService.calculateDistance,
    lookupPlace: jest.fn(),
  } };
});
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  clearDevicePosition();
});
jest.mock('../services/serviceDirections', () => ({ getServiceRoute: jest.fn() }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../home/HomeControls', () => ({ HomeToolbar: 'HomeToolbar' }));
jest.mock('../home/HomeMap', () => ({ HomeMap: 'HomeMap' }));
jest.mock('../reporting/ReportSheet', () => ({ ReportSheet: 'ReportSheet', TrackingDrawer: 'TrackingDrawer' }));

test('denying location keeps the destination and returning from Settings retries that same route', async () => {
  const place = { name: 'Test clinic', category: 'Hospitals', latitude: 27.72, longitude: 85.32 };
  const fix = { kind: 'fresh', latitude: 27.71, longitude: 85.31, timestamp: Date.now(), accuracyM: 30 };
  const pins = [[fix.latitude, fix.longitude], [place.latitude, place.longitude]];
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: false })
    .mockResolvedValue({ granted: true, canAskAgain: true });
  Location.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: fix.latitude, longitude: fix.longitude, accuracy: fix.accuracyM },
    timestamp: fix.timestamp,
  });
  LocationService.lookupPlace.mockResolvedValue({ address: "Balkot test origin" });
  getServiceRoute.mockResolvedValue({ points: pins, distance_m: 1200, minutes: 3 });
  let resume;
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    resume = listener;
    return { remove: () => {} };
  });

  let tree;
  try {
    await act(async () => {
      tree = create(<ServiceDirections place={place} reduced onBack={() => {}} onCall={() => {}} onEmergency={() => {}} />);
    });
    expect(JSON.stringify(tree.toJSON())).toContain('Location is off. We can’t draw a route from you.');
    expect(getServiceRoute).not.toHaveBeenCalled();
    expect(tree.root.findByType('HomeMap').props.state.directions).toEqual({
      destination: { lat: place.latitude, lng: place.longitude }, route: [],
    });
    const actions = tree.root.findAllByType(Pressable);
    const action = text => actions.find(button => button.findAll(node => node.props.children === text).length > 0);
    expect(action('Open in Maps')).toBeDefined();
    await act(async () => action('Open settings').props.onPress());
    expect(settings).toHaveBeenCalledTimes(1);
    await act(async () => resume('active'));
    expect(getServiceRoute).toHaveBeenCalledWith(fix, place);
    expect(LocationService.lookupPlace).toHaveBeenCalledWith(fix.latitude, fix.longitude);
    expect(tree.root.findByType('HomeToolbar').props.location).toBe('Balkot test origin');
    expect(tree.root.findByType('HomeMap').props.state.directions.route).toEqual(pins);

    Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    await act(async () => resume('active'));
    expect(JSON.stringify(tree.toJSON())).toContain('Location is off. We can’t draw a route from you.');
    expect(tree.root.findByType('HomeMap').props.state).toMatchObject({
      point: null,
      directions: { destination: { lat: place.latitude, lng: place.longitude }, route: [] },
    });
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.restoreAllMocks();
  }
});

test('Home Directions updates the shared map and uses the draggable drawer', async () => {
  const place = { name: 'Test clinic', category: 'Hospitals', latitude: 27.72, longitude: 85.32 };
  const onMapChange = jest.fn();
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  let tree;
  try {
    await act(async () => {
      tree = create(<ServiceDirections place={place} reduced onBack={() => {}} onMapChange={onMapChange} />);
    });
    expect(tree.root.findAllByType('HomeMap')).toHaveLength(0);
    const drawer = tree.root.findByType('TrackingDrawer');
    expect(drawer.props.gripName).toBe('directions');
    expect(onMapChange.mock.lastCall[0].directions.destination).toEqual({ lat: place.latitude, lng: place.longitude });
    act(() => drawer.props.onHeightChange(40));
    expect(onMapChange.mock.lastCall[0].bottom).toBe(drawer.props.bottom + 40);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test('Directions uses the shared position while the address is pending', async () => {
  const place = { name: 'Test clinic', category: 'Hospitals', latitude: 27.72, longitude: 85.32 };
  const position = {
    coords: { latitude: 27.71, longitude: 85.31, accuracy: 18 },
    timestamp: Date.now(),
  };
  rememberDevicePosition(position);
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  LocationService.lookupPlace.mockReturnValue(new Promise(() => {}));
  getServiceRoute.mockResolvedValue({ points: [[27.71, 85.31], [27.72, 85.32]], distance_m: 1200, minutes: 3 });

  let tree;
  try {
    await act(async () => {
      tree = create(<ServiceDirections place={place} reduced onBack={() => {}} />);
    });
    expect(getServiceRoute).toHaveBeenCalledWith(expect.objectContaining({
      latitude: 27.71, longitude: 85.31, timestamp: position.timestamp,
    }), place);
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(tree.root.findByType('HomeMap').props.state.directions.route).toHaveLength(2);
    await act(async () => {
      rememberDevicePosition({ ...position, timestamp: position.timestamp + 1,
        coords: { ...position.coords, latitude: 27.7101 } });
    });
    expect(getServiceRoute).toHaveBeenCalledTimes(1);
    await act(async () => {
      rememberDevicePosition({ ...position, timestamp: position.timestamp + 2,
        coords: { ...position.coords, latitude: 27.711 } });
    });
    expect(getServiceRoute).toHaveBeenCalledTimes(2);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
