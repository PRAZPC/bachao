import React from 'react';
import { act, create } from 'react-test-renderer';
import { AppState, Pressable } from 'react-native';
import { GuardianAlertBanner } from '../guardian/GuardianAlertBanner';
import { GuardiansService } from '../../app/services/api/guardians.service';
import { connectGuardianAlerts, incomingGuardianAlert } from '../../app/services/guardianSocket';

const mockInvalidateQueries = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => mockQueryClient,
}));
const mockQueryClient = { invalidateQueries: mockInvalidateQueries };

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('../../app/services/api/client', () => ({ ApiClient: { getToken: jest.fn() } }));
jest.mock('../../app/services/api/guardians.service', () => ({
  GuardiansService: { getMyProfile: jest.fn() },
}));
jest.mock('../../app/services/guardianSocket', () => ({
  ...jest.requireActual('../../app/services/guardianSocket'),
  connectGuardianAlerts: jest.fn(),
}));

let tree;
let deliver;
let signal;
let changeAppState;
let disconnect;
let savedAppState;
const reviewLabel = 'Review new Guardian alert';

function button(label) {
  return tree.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === label);
}

beforeEach(() => {
  savedAppState = AppState.currentState;
  AppState.currentState = 'active';
  disconnect = jest.fn();
  GuardiansService.getMyProfile.mockResolvedValue({ is_approved: true });
  connectGuardianAlerts.mockImplementation(({ onIncoming, onEvent }) => {
    deliver = onIncoming;
    signal = onEvent;
    return disconnect;
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_name, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() };
  });
});

afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = undefined;
  AppState.currentState = savedAppState;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('uses incident IDs from targeted notices only', () => {
  expect(incomingGuardianAlert({ event: 'GUARDIANS_PINGED', incident_id: 7 })).toEqual({ incidentId: 7 });
  expect(incomingGuardianAlert({ event: 'INCIDENT_ESCALATED', incident: { id: 7 } })).toEqual({ incidentId: 7 });
  expect(incomingGuardianAlert({ event: 'INCIDENT_STATUS_CHANGED', incident_id: 7 })).toBeNull();
  expect(incomingGuardianAlert({ event: 'GUARDIANS_PINGED', incident_id: '7' })).toBeNull();
});

test('an approved guardian can dismiss one alert and review the next directly', async () => {
  await act(async () => { tree = create(<GuardianAlertBanner active />); });
  await act(async () => deliver({ incidentId: 7 }));
  expect(button(reviewLabel)).toBeDefined();
  await act(async () => button('Dismiss Guardian alert').props.onPress());
  await act(async () => deliver({ incidentId: 7 }));
  expect(button(reviewLabel)).toBeUndefined();
  await act(async () => deliver({ incidentId: 8 }));
  await act(async () => button(reviewLabel).props.onPress());
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(online)/guardian-incidents', params: { incident: '8' } });
  await act(async () => changeAppState('background'));
  expect(disconnect).toHaveBeenCalledTimes(1);
});

test('unapproved accounts do not connect for incoming alerts', async () => {
  GuardiansService.getMyProfile.mockResolvedValue({ is_approved: false });
  await act(async () => { tree = create(<GuardianAlertBanner active />); });
  expect(connectGuardianAlerts).not.toHaveBeenCalled();
  expect(button(reviewLabel)).toBeUndefined();
});

test('updates the profile alert preview using the existing foreground connection', async () => {
  await act(async () => { tree = create(<GuardianAlertBanner active />); });
  await act(async () => signal('GUARDIANS_PINGED'));
  expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['profile', 'guardian-alert-preview'] });
});
