import React from 'react';
import { AppState } from 'react-native';
import { act, create } from 'react-test-renderer';
import SmsReceiptPanel from '../SmsReceiptPanel';
import ApiClient from '../../app/services/api/client';
import SOSService from '../../app/services/api/sos.service';
import { API_ENDPOINTS } from '../../app/config/api.config';

jest.mock('expo-router', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../ui', () => ({
  Card: 'Card', Button: 'Button', StatusChip: 'StatusChip',
}));
jest.mock('../../app/services/api/client', () => ({
  __esModule: true, default: { post: jest.fn() },
}));
jest.mock('../../app/services/api/sos.service', () => ({
  __esModule: true, default: { getStatus: jest.fn() },
}));

const packet = 'test-packet';
const receipt = { status: 'received', reference: 'test-incident' };
const changed = jest.fn();
let tree;

function panel(online) {
  return <SmsReceiptPanel packet={packet} online={online} onReceiptChange={changed} />;
}

async function mount(online) {
  await act(async () => { tree = create(panel(online)); });
}

function button(label) {
  return tree.root.findByType('Button').props.label === label
    ? tree.root.findByType('Button')
    : (() => { throw new Error(`Expected button "${label}"`); })();
}

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({
    remove: jest.fn(),
  }));
});

afterEach(async () => {
  if (tree) await act(async () => { tree.unmount(); });
  tree = undefined;
  jest.restoreAllMocks();
  jest.resetAllMocks();
});

test('reconnect checks the original packet and waits for gateway confirmation', async () => {
  ApiClient.post.mockResolvedValueOnce({ status: 'unconfirmed' });
  await mount(false);
  expect(ApiClient.post).not.toHaveBeenCalled();
  expect(button('Check again').props.disabled).toBe(true);

  await act(async () => { tree.update(panel(true)); });
  expect(ApiClient.post).toHaveBeenCalledTimes(1);
  expect(ApiClient.post).toHaveBeenCalledWith(
    API_ENDPOINTS.SMS_RECEIPT, { body: packet }, expect.any(Object),
  );
  expect(tree.root.findByType('StatusChip').props.label).toBe('Delivery unconfirmed');
  expect(SOSService.getStatus).not.toHaveBeenCalled();
});

test('a status failure preserves the receipt and refresh retries tracking', async () => {
  ApiClient.post.mockResolvedValue(receipt);
  SOSService.getStatus.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 'resolved' });
  await mount(true);
  expect(changed).toHaveBeenCalledWith(packet);
  expect(tree.root.findByType('StatusChip').props.label).toBe('Received by Bachao');
  expect(JSON.stringify(tree.toJSON())).toContain('Could not refresh');

  await act(async () => { button('Refresh status').props.onPress(); });
  expect(SOSService.getStatus.mock.calls).toEqual([
    [receipt.reference], [receipt.reference],
  ]);
  expect(ApiClient.post.mock.calls.map(([url, body]) => [url, body])).toEqual([
    [API_ENDPOINTS.SMS_RECEIPT, { body: packet }],
    [API_ENDPOINTS.SMS_RECEIPT, { body: packet }],
  ]);
  expect(JSON.stringify(tree.toJSON())).toContain('Resolved');
});

test('a receipt arriving after leaving the screen does not start tracking', async () => {
  let finish;
  ApiClient.post.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await mount(true);
  await act(async () => { tree.unmount(); });
  tree = undefined;
  await act(async () => { finish(receipt); });
  expect(changed).not.toHaveBeenCalled();
  expect(SOSService.getStatus).not.toHaveBeenCalled();
});
