import React from 'react';
import { act, create } from 'react-test-renderer';
import SOSPreviewScreen from '../../app/(offline)/sos-preview';
import ApiClient from '../../app/services/api/client';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ type: 'medical' }) }));
jest.mock('../reporting/SOSReview', () => ({ SOSReview: 'SOSReview' }));
jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: {
    getToken: jest.fn(),
    getSessionVersion: jest.fn(),
    subscribeSession: jest.fn(),
  },
}));

test('a guest can review immediately and online delivery requires a signed-in session', async () => {
  let session = 0;
  let notify;
  let resolveToken;
  ApiClient.getSessionVersion.mockImplementation(() => session);
  ApiClient.subscribeSession.mockImplementation(listener => {
    notify = listener;
    return () => {};
  });
  ApiClient.getToken.mockReturnValueOnce(new Promise(resolve => { resolveToken = resolve; }));

  let tree;
  try {
    await act(async () => { tree = create(<SOSPreviewScreen />); });
    const review = () => tree.root.findByType('SOSReview').props;
    expect(review()).toMatchObject({ params: { type: 'medical' }, allowOnline: false });
    await act(async () => resolveToken(null));
    expect(review().allowOnline).toBe(false);

    ApiClient.getToken.mockResolvedValueOnce('signed-in-fixture');
    await act(async () => { session++; notify(); });
    expect(review().allowOnline).toBe(true);

    ApiClient.getToken.mockResolvedValueOnce(null);
    await act(async () => { session++; notify(); });
    expect(review().allowOnline).toBe(false);
  } finally {
    if (tree) act(() => tree.unmount());
  }
});
