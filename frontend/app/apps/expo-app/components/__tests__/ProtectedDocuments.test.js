import React from 'react';
import { act, create } from 'react-test-renderer';
import { AppState, Pressable } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

import { ProtectedDocuments } from '../profile/ProtectedDocuments';
import { useOwnPhoto } from '../profile/useOwnPhoto';

jest.mock('expo-router', () => ({ useFocusEffect: cb => require('react').useEffect(cb, [cb]) }));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0 },
  getEnrolledLevelAsync: jest.fn(),
  authenticateAsync: jest.fn(),
}));
jest.mock('../profile/useOwnPhoto', () => ({ useOwnPhoto: jest.fn(() => ({ status: 'none' })) }));

let tree;
let appState;
beforeEach(() => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    appState = callback;
    return { remove: () => {} };
  });
  LocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(1);
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = undefined;
  jest.restoreAllMocks();
});

async function open() {
  await act(async () => { tree = create(<ProtectedDocuments userId={42} />); });
}

function verify() {
  return act(async () => tree.root.findByType(Pressable).props.onPress());
}

test('identity files are fetched only after verification and relocked on backgrounding', async () => {
  LocalAuthentication.authenticateAsync.mockResolvedValue({ success: true });
  await open();
  expect(useOwnPhoto).not.toHaveBeenCalled();
  await verify();
  expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1);
  expect([...new Set(useOwnPhoto.mock.calls.map(args => args[0]))]).toEqual(['citizenship_front', 'citizenship_back', 'photo']);
  const callsWhileUnlocked = useOwnPhoto.mock.calls.length;

  act(() => appState('background'));
  act(() => appState('active'));
  expect(JSON.stringify(tree.toJSON())).toContain('Verify to view');
  expect(useOwnPhoto).toHaveBeenCalledTimes(callsWhileUnlocked);
});

test('a device without an enrolled lock cannot open the documents', async () => {
  LocalAuthentication.getEnrolledLevelAsync.mockResolvedValue(0);
  await open();
  await verify();
  expect(JSON.stringify(tree.toJSON())).toContain('Set up a device lock');
  expect(LocalAuthentication.authenticateAsync).not.toHaveBeenCalled();
  expect(useOwnPhoto).not.toHaveBeenCalled();
});
