import React from 'react';
import { act, create } from 'react-test-renderer';
import { Pressable } from 'react-native';
import OrganizationAlertsScreen from '../../app/(online)/organization-alerts';
import { OrganizationsService } from '../../app/services/api/organization.service';
import { toOrganizationAlert } from '../../app/services/organizationAlerts';
import { DrawerTabs } from '../ui/DrawerTabs';

let mockDeliverAlert;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockRouteParams,
  useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: jest.fn() }),
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }) => children,
}));
jest.mock('../home/HomeGlass', () => ({ HomeGlass: 'HomeGlass' }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../IncidentMap', () => 'IncidentMap');
jest.mock('../organization/OrganizationMembersList', () => ({ OrganizationMembersList: 'OrganizationMembersList' }));
jest.mock('../../app/services/api/client', () => ({ __esModule: true, default: {} }));
jest.mock('../../app/services/api/organization.service', () => ({
  OrganizationsService: { getAbilities: jest.fn(), getIncidents: jest.fn() },
}));
jest.mock('../../app/services/organizationAlerts', () => ({
  ...jest.requireActual('../../app/services/organizationAlerts'),
  connectOrganizationAlerts: options => {
    mockDeliverAlert = options.onAlert;
    return () => {};
  },
}));
jest.mock('../../app/services/guardianIncidents', () => ({
  minutesAgo: () => null,
  startRepeating: refresh => { void refresh(); return () => {}; },
}));

const abilities = {
  can_receive_alerts: true,
  can_view_details: true,
  can_update_status: false,
  organization: { id: 1, name: 'QA organization' },
};
const incident = { id: 2, type: 'Fire', latitude: 27.7, longitude: 85.3, status: 'active' };
let tree;
let mockRouteParams = {};

beforeEach(() => {
  mockRouteParams = {};
  OrganizationsService.getAbilities.mockResolvedValue(abilities);
  OrganizationsService.getIncidents.mockResolvedValue({ incidents: [incident] });
});

afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = undefined;
  mockDeliverAlert = undefined;
  jest.clearAllMocks();
});

function action(label) {
  return tree.root.findAllByType(Pressable).find(button =>
    button.props.accessibilityLabel === label ||
    button.findAll(node => node.props.children === label).length > 0);
}

function pane(name) {
  return tree.root.findAllByProps({ testID: 'home-pane-organization-' + name }).at(-1);
}

test('Incident is a closable tab and Alerts and Members retain their mounted panes', async () => {
  await act(async () => { tree = create(<OrganizationAlertsScreen />); });
  expect(action('Incident')).toBeUndefined();
  const main = tree.root.findByType('HomeGlass');
  const tabs = tree.root.findByType(DrawerTabs);
  const alerts = pane('alerts');
  await act(async () => action('Fire').props.onPress());
  expect(tabs.props.selected).toBe('Incident');
  expect(pane('incident').props.accessibilityElementsHidden).toBe(false);
  expect(alerts.props.accessibilityElementsHidden).toBe(true);
  const map = tree.root.findByType('IncidentMap');

  await act(async () => action('Members').props.onPress());
  expect(tabs.props.selected).toBe('Members');
  const members = tree.root.findByType('OrganizationMembersList');
  await act(async () => action('Alerts').props.onPress());
  expect(tree.root.findByType('HomeGlass')).toBe(main);
  expect(tree.root.findByType(DrawerTabs)).toBe(tabs);
  expect(tree.root.findByType('OrganizationMembersList')).toBe(members);
  expect(tree.root.findByType('IncidentMap')).toBe(map);
  expect(pane('alerts')).toBe(alerts);

  await act(async () => action('Incident').props.onPress());
  await act(async () => action('Close Incident').props.onPress());
  expect(tabs.props.selected).toBe('Alerts');
  expect(action('Incident')).toBeUndefined();
  expect(tree.root.findAllByType('IncidentMap')).toHaveLength(0);
});

test('a member without incident detail access cannot open the incident tab', async () => {
  OrganizationsService.getAbilities.mockResolvedValue({ ...abilities, can_view_details: false });
  await act(async () => { tree = create(<OrganizationAlertsScreen />); });
  expect(action('Fire').props.disabled).toBe(true);
  expect(action('Incident')).toBeUndefined();
  expect(action('Members')).toBeDefined();
});


test('a workspace shortcut opens an active incident only with the required permission', async () => {
  mockRouteParams = { incident: '2' };
  await act(async () => { tree = create(<OrganizationAlertsScreen />); });
  expect(tree.root.findByType(DrawerTabs).props.selected).toBe('Incident');
  expect(tree.root.findAllByType('IncidentMap')).toHaveLength(1);
});

test('a viewer cannot open details through a workspace shortcut', async () => {
  mockRouteParams = { incident: '2' };
  OrganizationsService.getAbilities.mockResolvedValue({ ...abilities, can_view_details: false });
  await act(async () => { tree = create(<OrganizationAlertsScreen />); });
  expect(tree.root.findByType(DrawerTabs).props.selected).toBe('Alerts');
  expect(tree.root.findAllByType('IncidentMap')).toHaveLength(0);
});


test('an incident notification appears only in its own organization workspace', async () => {
  mockRouteParams = { organization: '1' };
  await act(async () => { tree = create(<OrganizationAlertsScreen />); });
  const createAlert = id => toOrganizationAlert({
    event: 'ORGANIZATION_ALERT',
    organization: { id, name: 'QA organization' },
    incident: { id: 9, type: 'Flood' },
  });
  await act(async () => mockDeliverAlert(createAlert(2)));
  expect(tree.root.findAll(node => node.props.children === 'New alert: Flood')).toHaveLength(0);
  await act(async () => mockDeliverAlert(createAlert(1)));
  expect(tree.root.findAll(node => node.props.children === 'New alert: Flood').length).toBeGreaterThan(0);
});
