import React from 'react';
import { act, create } from 'react-test-renderer';
import { BackHandler, Modal, Platform, Pressable, StyleSheet } from 'react-native';
import { CitizenAlerts } from '../alerts/CitizenAlerts';
import { HomePanelTabs } from '../home/HomePanelTabs';
import ApiClient from '../../app/services/api/client';
import { SOSService } from '../../app/services/api/sos.service';

jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }) => children,
  GestureHandlerRootView: require('react-native').View,
}));

jest.mock('expo-router', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../home/HomeGlass', () => ({ HomeGlass: 'HomeGlass' }));
jest.mock('../../app/services/smsHandoffStorage', () => ({ readSmsHandoffDetails: async () => null }));
jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { getSessionVersion: jest.fn(), subscribeSession: jest.fn() },
}));
jest.mock('../../app/services/api/sos.service', () => ({
  SOSService: { getAlerts: jest.fn(), getActiveReport: jest.fn() },
}));

const closed = {
  id: 'closed-report:closed', reference: 'closed-report', type: 'Medical', status: 'resolved',
  kind: 'closed', occurred_at: '2026-12-01T18:00:00Z',
};
const active = { reference: 'live-report', type: 'Fire', status: 'active' };
const listeners = new Set();
let tree;
let session;
let props;

beforeEach(() => {
  session = 1;
  props = { open: true, visible: true, online: true, bottom: 96, reduced: true, onClose: jest.fn(), onTrack: jest.fn() };
  ApiClient.getSessionVersion.mockImplementation(() => session);
  ApiClient.subscribeSession.mockImplementation(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  });
  SOSService.getAlerts.mockResolvedValue([closed]);
  SOSService.getActiveReport.mockResolvedValue(active);
});

afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = undefined;
  listeners.clear();
  jest.resetAllMocks();
});

function findButton(text) {
  return tree.root.findAllByType(Pressable).find(button =>
    button.findAll(node => node.props.children === text).length > 0);
}

function rendered() {
  if (tree.toJSON() == null) return 'null';
  return tree.root.findAll(node => typeof node.type === 'string')
    .flatMap(node => node.children.filter(child => typeof child === 'string'))
    .join(' ');
}

test('the active shortcut tracks its server reference and a closed event is read-only', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  await act(async () => findButton('Resume tracking').props.onPress());
  expect(props.onTrack).toHaveBeenCalledWith(active);
  await act(async () => findButton('Report closed').props.onPress());
  expect(rendered()).toContain('Closed reports are read-only.');
  expect(findButton('Open tracking')).toBeUndefined();
});

test('going offline keeps this account’s alerts and changing accounts removes them', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  await act(async () => { tree.update(<CitizenAlerts {...props} online={false} />); });
  expect(rendered()).toContain('Showing saved alerts.');
  expect(rendered()).toContain('Report closed');
  expect(findButton('Resume tracking').props.disabled).toBe(true);
  await act(async () => {
    session += 1;
    listeners.forEach(listener => listener());
  });
  expect(rendered()).toContain('Reconnect to see your alerts.');
  expect(rendered()).not.toContain('Report closed');
  expect(SOSService.getAlerts).toHaveBeenCalledTimes(1);
});

test('a failed feed can retry and show the empty state', async () => {
  SOSService.getActiveReport.mockResolvedValue(null);
  SOSService.getAlerts.mockRejectedValueOnce(new Error('request failed')).mockResolvedValue([]);
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  expect(rendered()).toContain('Couldn’t refresh.');
  await act(async () => findButton('Retry').props.onPress());
  expect(rendered()).toContain('No alerts yet');
});

test('an open feed refreshes from the server and stops when the sheet is hidden', async () => {
  jest.useFakeTimers();
  try {
    const accepted = { ...closed, id: 'live-report:accepted', reference: 'live-report', status: 'in_progress', kind: 'accepted' };
    await act(async () => { tree = create(<CitizenAlerts {...props} />); });
    expect(findButton('Responder accepted')).toBeUndefined();
    SOSService.getAlerts.mockResolvedValue([accepted, closed]);
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(findButton('Responder accepted')).toBeDefined();

    await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} />); });
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(SOSService.getAlerts).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});

test('the list closes with an X and only details use Back to Alerts', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  const action = label => tree.root.findAllByType(Pressable).find(button => button.props.accessibilityLabel === label);

  expect(action('Close Alerts')).toBeDefined();
  expect(action('Back to Alerts')).toBeUndefined();
  await act(async () => findButton('Report closed').props.onPress());
  expect(action('Close Alerts')).toBeUndefined();
  await act(async () => action('Back to Alerts').props.onPress());
  expect(props.onClose).not.toHaveBeenCalled();

  await act(async () => findButton('Report closed').props.onPress());
  await act(async () => action('Dismiss alert details').props.onPress());
  expect(props.onClose).not.toHaveBeenCalled();
  act(() => action('Dismiss Alerts').props.onPress());
  expect(props.onClose).toHaveBeenCalledTimes(1);
});

test('Android shows Alerts without a native dialog and Back returns from details before closing', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  let goBack;
  const subscription = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    goBack = listener;
    return { remove: jest.fn() };
  });

  try {
    await act(async () => { tree = create(<CitizenAlerts {...props} />); });
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    await act(async () => findButton('Report closed').props.onPress());
    expect(rendered()).toContain('Closed reports are read-only.');
    act(() => { expect(goBack()).toBe(true); });
    expect(findButton('Report closed')).toBeDefined();
    expect(props.onClose).not.toHaveBeenCalled();
    act(() => { expect(goBack()).toBe(true); });
    expect(props.onClose).toHaveBeenCalledTimes(1);
    await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} />); });
    expect(tree.root.findAllByProps({ accessibilityElementsHidden: true }).length).toBeGreaterThan(0);
    await act(async () => { tree.update(<CitizenAlerts {...props} open={false} visible={false} />); });
    expect(rendered()).toBe('null');
  } finally {
    if (tree) await act(async () => { tree.unmount(); });
    tree = undefined;
    subscription.mockRestore();
    platform.restore();
  }
});


test('a tab switch preserves the open alert detail and hides its controls from accessibility', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  await act(async () => findButton('Report closed').props.onPress());
  await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} />); });
  expect(tree.root.findAllByProps({ accessibilityElementsHidden: true }).length).toBeGreaterThan(0);
  await act(async () => { tree.update(<CitizenAlerts {...props} />); });
  expect(rendered()).toContain('Closed reports are read-only.');
});

test('the Home panel tabs expose separate, full-size actions and selection to Android', async () => {
  const onSelect = jest.fn();
  await act(async () => {
    tree = create(<HomePanelTabs selected="alerts" bottom={96} onSelect={onSelect} />);
  });
  const tabs = tree.root.findAllByType(Pressable);
  expect(tabs.map(tab => tab.props.accessibilityState.selected)).toEqual([false, true]);
  expect(tabs.map(tab => tab.props.accessibilityRole)).toEqual(['tab', 'tab']);
  for (const tab of tabs) expect(StyleSheet.flatten(tab.props.style).minHeight).toBeGreaterThanOrEqual(48);
  act(() => tabs[0].props.onPress());
  expect(onSelect).toHaveBeenCalledWith('emergency');
});
