import { act, create } from 'react-test-renderer';
import { fetchOwnPhoto } from '../../app/services/profile-photo';
import { useOwnPhoto } from '../profile/useOwnPhoto';

jest.mock('../../app/services/profile-photo', () => ({ fetchOwnPhoto: jest.fn() }));

test('a photo that fails to render uses the same retry state as a failed download', async () => {
  let state;
  function Photo({ attempt }) {
    state = useOwnPhoto('photo', 12, attempt);
    return null;
  }
  const first = { uri: 'file:///first.jpg', release: jest.fn() };
  const second = { uri: 'file:///second.jpg', release: jest.fn() };
  fetchOwnPhoto.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  let tree;
  try {
    await act(async () => { tree = create(<Photo attempt={0} />); });
    expect(state).toMatchObject({ status: 'ready', uri: first.uri });
    const staleError = state.onError;
    act(() => staleError());
    expect(state).toEqual({ status: 'error' });
    await act(async () => tree.update(<Photo attempt={1} />));
    expect(first.release).toHaveBeenCalledTimes(1);
    expect(state).toMatchObject({ status: 'ready', uri: second.uri });
    act(() => staleError());
    expect(state).toMatchObject({ status: 'ready', uri: second.uri });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
  expect(second.release).toHaveBeenCalledTimes(1);
});

test('a missing profile photo stays in the placeholder state', async () => {
  let state;
  function Photo() {
    state = useOwnPhoto('photo', 13);
    return null;
  }
  fetchOwnPhoto.mockResolvedValueOnce(null);
  let tree;
  try {
    await act(async () => { tree = create(<Photo />); });
    expect(state).toEqual({ status: 'none' });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
