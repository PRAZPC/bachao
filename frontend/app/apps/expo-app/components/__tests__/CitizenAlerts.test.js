import React from 'react';
import { act, create } from 'react-test-renderer';
import { Animated, AppState, BackHandler, Modal, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { EmergencySheet, emergencySheetHeight } from '../home/EmergencySheet';
import { HomeDrawerTabs } from '../home/HomeDrawerTabs';
import { useQuery } from '@tanstack/react-query';
import { CitizenAlerts } from '../alerts/CitizenAlerts';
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
jest.mock('../../app/services/api/liveLocation', () => ({ LiveLocationService: { received: jest.fn() } }));
jest.mock('../IncidentMap', () => ({ __esModule: true, default: 'IncidentMap' }));
jest.mock('@tanstack/react-query', () => ({ useQuery: jest.fn() }));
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
  Object.defineProperty(AppState, 'currentState', { configurable: true, writable: true, value: 'active' });
  session = 1;
  useQuery.mockReturnValue({ isSuccess: true, data: { shares: [] } });
  props = { open: true, visible: true, online: true, focused: true, reduced: true, onClose: jest.fn(), onTrack: jest.fn() };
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

test('an open tab refreshes across pane switches and pauses when Home loses focus', async () => {
  jest.useFakeTimers();
  try {
    const accepted = { ...closed, id: 'live-report:accepted', reference: 'live-report', status: 'in_progress', kind: 'accepted' };
    await act(async () => { tree = create(<CitizenAlerts {...props} />); });
    expect(findButton('Responder accepted')).toBeUndefined();
    SOSService.getAlerts.mockResolvedValue([accepted, closed]);
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(findButton('Responder accepted')).toBeDefined();

    await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} />); });
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(SOSService.getAlerts).toHaveBeenCalledTimes(3);
    await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} focused={false} />); });
    await act(async () => { jest.advanceTimersByTime(30000); });
    expect(SOSService.getAlerts).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});

test('alert details return to the feed without closing the tab', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  const back = () => tree.root.findAllByType(Pressable).find(button => button.props.accessibilityLabel === 'Back to Alerts');
  expect(back()).toBeUndefined();
  await act(async () => findButton('Report closed').props.onPress());
  await act(async () => back().props.onPress());
  expect(findButton('Report closed')).toBeDefined();
  expect(props.onClose).not.toHaveBeenCalled();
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


test('hiding the feed preserves the open alert detail and hides its controls from accessibility', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  await act(async () => findButton('Report closed').props.onPress());
  await act(async () => { tree.update(<CitizenAlerts {...props} visible={false} />); });
  expect(tree.root.findAllByProps({ accessibilityElementsHidden: true }).length).toBeGreaterThan(0);
  await act(async () => { tree.update(<CitizenAlerts {...props} />); });
  expect(rendered()).toContain('Closed reports are read-only.');
});


test('the drawer tabs expose selection and independent full-size open and close targets', async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  await act(async () => {
    tree = create(<HomeDrawerTabs selected="alerts" onSelect={onSelect} onClose={onClose} />);
  });
  const [emergency, alerts, close] = tree.root.findAllByType(Pressable);
  expect([emergency, alerts].map(tab => tab.props.accessibilityState.selected)).toEqual([false, true]);
  expect([emergency, alerts].every(tab => tab.props.accessibilityRole === 'tab')).toBe(true);
  for (const action of [emergency, alerts, close]) {
    expect(StyleSheet.flatten(action.props.style).minHeight).toBeGreaterThanOrEqual(48);
  }
  expect(close.props.accessibilityLabel).toBe('Close Alerts');
  act(() => emergency.props.onPress());
  expect(onSelect).toHaveBeenCalledWith('emergency');
  act(() => close.props.onPress());
  expect(onClose).toHaveBeenCalledTimes(1);
});


test('switching drawer tabs keeps one glass frame, tab strip and content instance at the same height', async () => {
  const state = { kind: 'idle' };
  const height = emergencySheetHeight(state);
  const sheet = alertsSelected => <EmergencySheet bottom={96} height={height} state={state}
    collapsed={false} reduced alertsSelected={alertsSelected} tileEntrance={{ opacity: new Animated.Value(1), onLoad: jest.fn() }}
    categoryQuery="" onCategoryQuery={jest.fn()} onCollapse={jest.fn()} onState={jest.fn()} onReport={jest.fn()}
    tabs={<HomeDrawerTabs selected={alertsSelected ? 'alerts' : 'emergency'} onSelect={jest.fn()} onClose={jest.fn()} />}
    alerts={<Text>Active test alert</Text>} />;

  await act(async () => { tree = create(sheet(false)); });
  const frame = tree.root.findByType('HomeGlass');
  const tabStrip = tree.root.findByType(HomeDrawerTabs);
  const emergency = tree.root.findAllByProps({ testID: 'home-pane-emergency-drawer' }).at(-1);
  const alerts = tree.root.findAllByProps({ testID: 'home-pane-alerts-drawer' }).at(-1);
  expect(emergency.props.accessibilityElementsHidden).toBe(false);
  expect(alerts.props.accessibilityElementsHidden).toBe(true);

  await act(async () => { tree.update(sheet(true)); });
  expect(tree.root.findByType('HomeGlass')).toBe(frame);
  expect(tree.root.findByType(HomeDrawerTabs)).toBe(tabStrip);
  expect(tree.root.findByType(EmergencySheet).props.height).toBe(height);
  expect(emergency.props.accessibilityElementsHidden).toBe(true);
  expect(alerts.props.accessibilityElementsHidden).toBe(false);
});


test('the citizen feed stays mounted under report details and only shows role choices when available', async () => {
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  expect(rendered()).not.toContain('Citizen');
  expect(rendered()).not.toContain('Your report');
  expect(tree.root.findAll(node => node.props.accessibilityRole === 'header' && node.props.children === 'Alerts'))
    .toHaveLength(0);
  const feed = tree.root.findAllByProps({ testID: 'home-pane-alerts-feed' }).at(-1);
  const row = findButton('Report closed');
  expect(row.props.accessibilityRole).toBe('button');

  await act(async () => row.props.onPress());
  expect(feed.props.accessibilityElementsHidden).toBe(true);
  expect(rendered()).toContain('Report CLOSED-R');
  expect(rendered()).toContain('Medical');
  const back = tree.root.findAllByType(Pressable).find(button => button.props.accessibilityLabel === 'Back to Alerts');
  await act(async () => back.props.onPress());
  expect(feed.props.accessibilityElementsHidden).toBe(false);
  expect(findButton('Report closed')).toBe(row);

  await act(async () => { tree.update(<CitizenAlerts {...props} onGuardian={jest.fn()} />); });
  expect(rendered()).toContain('Citizen');
  expect(findButton('Guardian')).toBeDefined();
});


test('an incoming location opens its map and hides it when authorization is gone', async () => {
  const share = { id: 12, sender: 'Test sender', latitude: 27.71, longitude: 85.32,
    active: true, updated_at: new Date().toISOString() };
  useQuery.mockReturnValue({ isSuccess: true, data: { shares: [share] } });
  await act(async () => { tree = create(<CitizenAlerts {...props} />); });
  await act(async () => findButton('Test sender shared a location').props.onPress());
  expect(tree.root.findByType('IncidentMap').props.view).toEqual({ lat: 27.71, lng: 85.32, zoom: 15 });
  useQuery.mockReturnValue({ isSuccess: true, data: { shares: [] } });
  await act(async () => { tree.update(<CitizenAlerts {...props} />); });
  expect(rendered()).toContain('This location is no longer available.');
  expect(tree.root.findAllByType('IncidentMap')).toHaveLength(0);
});
