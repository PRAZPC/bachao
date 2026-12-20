import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, act } from 'react-test-renderer';
import ApiClient from '../../app/services/api/client';
import { useNearbyDestination } from '../services/useNearbyDestination';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { getToken: jest.fn(), getSessionVersion: jest.fn(() => 0) },
}));

jest.mock('../services/serviceDirectory', () => ({
  findDirectoryPlace: id => id === 'clinic' ? { id, name: 'Test clinic' } : null,
}));

const place = { id: 'clinic', name: 'Test clinic' };

test('remembers only the signed-in account’s destination across a restart and clears it on Back', async () => {
  const account = subject => 'header.' + Buffer.from(JSON.stringify({ sub: subject })).toString('base64url') + '.signature';
  const onRestore = jest.fn();
  let current;
  let tree;
  function Screen() {
    current = useNearbyDestination(true, true, onRestore);
    return null;
  }

  try {
    await AsyncStorage.clear();
    ApiClient.getToken.mockResolvedValue(account('one'));
    await act(async () => { tree = create(<Screen />); });
    await act(async () => { current.selectDestination(place); });
    expect(await AsyncStorage.getItem('bachao:nearby-destination:v1:one')).toBe('clinic');
    await act(async () => { tree.unmount(); });

    ApiClient.getToken.mockResolvedValue(account('two'));
    await act(async () => { tree = create(<Screen />); });
    expect(current.destination).toBeNull();
    expect(onRestore).not.toHaveBeenCalled();
    await act(async () => { tree.unmount(); });

    ApiClient.getToken.mockResolvedValue(account('one'));
    await act(async () => { tree = create(<Screen />); });
    expect(current.destination).toEqual(place);
    expect(onRestore).toHaveBeenCalledTimes(1);
    await act(async () => { current.selectDestination(null); });
    expect(await AsyncStorage.getItem('bachao:nearby-destination:v1:one')).toBeNull();
    await act(async () => { tree.unmount(); });
    await act(async () => { tree = create(<Screen />); });
    expect(current.destination).toBeNull();
  } finally {
    if (tree) await act(async () => { tree.unmount(); });
    await AsyncStorage.clear();
  }
});
