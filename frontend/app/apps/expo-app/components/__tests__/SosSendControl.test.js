import React from 'react';
import { act, create } from 'react-test-renderer';
import { AppState, Modal, Pressable, Text } from 'react-native';
import SosSendControl from '../SosSendControl';

jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }) => children,
  GestureHandlerRootView: require('react-native').View,
}));

jest.mock('expo-router', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../ui', () => ({ Button: 'Button' }));

let tree;
let send;

beforeEach(() => {
  Object.defineProperty(AppState, 'currentState', { configurable: true, writable: true, value: 'active' });
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => {} });
  send = jest.fn().mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function mount(prepareSms = false) {
  act(() => { tree = create(<SosSendControl onSend={send} appearance="home" prepareSms={prepareSms} />); });
}

function press(label) {
  const control = tree.root.findAllByType(Pressable).find(item => item.props.accessibilityLabel === label ||
    item.findAll(node => node.props.children === label).length > 0);
  act(() => control.props.onPress());
}

test('a short hold stays in review and never sends', () => {
  mount();
  const control = tree.root.findAllByType(Pressable).find(item => item.props.onPressIn);
  act(() => { control.props.onPressIn(); jest.advanceTimersByTime(300); control.props.onPressOut(); });
  act(() => jest.advanceTimersByTime(6000));
  expect(tree.root.findAllByType(Text).map(node => node.props.children).flat().join(' ')).toContain('Hold for one second to send SOS.');
  expect(send).not.toHaveBeenCalled();
});

test('a full hold starts the cancellable countdown only after one second', () => {
  mount();
  const control = tree.root.findAllByType(Pressable).find(item => item.props.onPressIn);
  act(() => { control.props.onPressIn(); jest.advanceTimersByTime(999); });
  expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  act(() => jest.advanceTimersByTime(1));
  expect(tree.root.findAllByType(Modal)).toHaveLength(1);
  press('Cancel send');
  act(() => jest.advanceTimersByTime(6000));
  expect(send).not.toHaveBeenCalled();
});

test('sending without holding can be undone during the whole five-second window', () => {
  mount();
  press('Can’t hold? Send without holding');
  press('Send SOS');
  act(() => jest.advanceTimersByTime(4900));
  expect(send).not.toHaveBeenCalled();
  press('Cancel send');
  act(() => jest.advanceTimersByTime(1000));
  expect(tree.root.findAllByType(Text).map(node => node.props.children).flat().join(' ')).toContain('Your draft is kept.');
  expect(send).not.toHaveBeenCalled();
});

test('Android Back cancels immediately after confirming an SOS', () => {
  mount();
  press('Can’t hold? Send without holding');
  const confirmation = tree.root.findByType(Modal);
  const close = confirmation.props.onRequestClose;
  act(() => {
    tree.root.findAllByType(Pressable).find(control =>
      control.findAll(node => node.props.children === 'Send SOS').length > 0
    ).props.onPress();
    close();
    jest.advanceTimersByTime(6000);
  });
  expect(tree.root.findAllByType(Text).map(node => node.props.children).flat().join(' ')).toContain('Your draft is kept.');
  expect(send).not.toHaveBeenCalled();
});

test('SMS confirmation prepares the draft without the SOS queue', async () => {
  mount(true);
  press('Can’t hold? Prepare without holding');
  await act(async () => press('Prepare SMS'));
  expect(send).toHaveBeenCalledTimes(1);
});
