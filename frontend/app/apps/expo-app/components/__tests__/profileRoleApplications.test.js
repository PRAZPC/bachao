import { Pressable, Text } from 'react-native';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { useRoleApplicationExit } from '../../app/hooks/useRoleApplicationExit';
import GuardianStatus from '../../app/(online)/guardian-status';
import VolunteerStatus from '../../app/(online)/volunteer-status';
import OrganizationStatus from '../../app/(online)/organization-status';
import AccountDetails from '../../app/(online)/account-details';
import Profile from '../../app/(online)/profile';
import { ProtectedDocuments } from '../profile/ProtectedDocuments';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack;
let mockStackIndex;
const mockDismissTo = jest.fn();
let mockAction;
const mockQueries = {};
const mockClient = { invalidateQueries: jest.fn() };

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ getState: () => ({ index: mockStackIndex }) }),
  useRouter: () => ({ push: mockPush, canGoBack: () => mockCanGoBack, back: mockBack, replace: mockReplace, dismissTo: mockDismissTo }),
  useLocalSearchParams: () => ({ action: mockAction }),
  Redirect: 'Redirect',
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@expo/vector-icons', () => ({ Feather: 'Feather' }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated/mock');
  return { ...actual, __esModule: true, default: actual.default, useReducedMotion: () => true };
});
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => mockClient,
  useQuery: ({ queryKey }) => mockQueries[queryKey[1]],
}));
jest.mock('../../app/services/session', () => ({ __esModule: true, default: {} }));
jest.mock('../../app/services/profile-photo', () => ({
  fetchOwnPhoto: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { subscribeSession: () => () => {}, getSessionVersion: () => 1 },
}));
jest.mock('../../app/hooks/useNetworkStatus', () => ({ useNetworkStatus: () => ({ canReachInternet: true }) }));
jest.mock('../../app/services/api/user.service', () => ({ UserService: {} }));
jest.mock('../../app/services/api/guardians.service', () => ({ GuardiansService: {} }));
jest.mock('../../app/services/api/organization.service', () => ({ OrganizationsService: {} }));
jest.mock('../../app/services/api/volunteer.service', () => ({ VolunteersService: {} }));

let tree;
const ready = data => ({ data, isSuccess: true, refetch: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  mockAction = 'account';
  mockCanGoBack = true;
  mockStackIndex = 1;
  Object.assign(mockQueries, {
    user: ready({ id: 1, name: 'Test user', role: 'user' }),
    guardian: ready(null),
    volunteer: ready({ volunteer: null }),
    organization: ready({ organization: null }),
    'organization-alert-access': ready(null),
  });
});

afterEach(() => {
  if (tree) act(() => { tree.unmount(); });
  tree = undefined;
});

async function mount(Screen = AccountDetails) {
  await act(async () => { tree = create(<Screen />); });
  if (Screen === AccountDetails && mockAction === 'account') {
    const roles = tree.root.findAllByType(Pressable).find(button =>
      button.findAll(node => node.props.children === 'Role applications').length > 0);
    act(() => roles.props.onPress());
  }
}

function action(label) {
  return tree.root.findAllByType(Pressable).find(button =>
    button.findAllByType(Text).some(text => text.props.children === label));
}

test.each([
  ['Apply to be a guardian', 'guardian'],
  ['Apply to volunteer', 'volunteer-kyc'],
  ['Apply as an organization', 'organization'],
])('%s opens the matching form from Profile', async (title, form) => {
  await mount();
  act(() => { action(title).props.onPress(); });
  expect(mockPush).toHaveBeenCalledWith({
    pathname: `/(auth)/(profile-forms)/${form}`,
    params: { from: 'profile' },
  });
});

test('existing applicants see status actions instead of Apply', async () => {
  mockQueries.guardian = ready({ is_approved: false });
  mockQueries.volunteer = ready({ volunteer: { stage: 'submitted' } });
  mockQueries.organization = ready({ organization: { name: 'Test organization' } });
  await mount();

  expect(tree.root.findAllByType(Text).some(text => text.props.children === 'Pending approval')).toBe(true);
  expect(action('Open Guardian alerts')).toBeUndefined();
  act(() => { action('View guardian application').props.onPress(); });
  expect(action('Apply to be a guardian')).toBeUndefined();
  expect(action('Apply to volunteer')).toBeUndefined();
  expect(action('Apply as an organization')).toBeUndefined();
  act(() => { action('View volunteer application').props.onPress(); });
  act(() => { action('View organization status').props.onPress(); });
  expect(mockPush.mock.calls).toEqual([
    [{ pathname: '/(online)/guardian-status', params: { from: 'account' } }],
    [{ pathname: '/(online)/volunteer-status', params: { from: 'account' } }],
    [{ pathname: '/(online)/organization-status', params: { from: 'account' } }],
  ]);
});

test('an approved guardian can open their alerts from the role card', async () => {
  mockQueries.guardian = ready({ is_approved: true });
  await mount();

  expect(action('Apply to be a guardian')).toBeUndefined();
  act(() => { action('Open Guardian alerts').props.onPress(); });
  expect(mockPush).toHaveBeenCalledWith('/(online)/guardian-incidents');
});

test('Guardian status preserves its last decision during refresh failure and offers retry', async () => {
  mockQueries.guardian = {
    ...ready({ is_approved: false, certificate_type: 'First aid' }),
    isError: true,
  };
  await mount(GuardianStatus);
  expect(tree.root.findAllByType(Text).some(text => text.props.children === 'Pending approval')).toBe(true);
  expect(action('Open Guardian alerts')).toBeUndefined();
  act(() => action('Try again').props.onPress());
  expect(mockQueries.guardian.refetch).toHaveBeenCalledWith({ cancelRefetch: false });

  mockQueries.guardian = ready({ is_approved: true, certificate_type: 'First aid' });
  await act(async () => { tree.update(<GuardianStatus />); });
  expect(action('Open Guardian alerts')).toBeDefined();
});

test('a failed or refreshing lookup does not offer a new application', async () => {
  mockQueries.guardian = { isError: true, refetch: jest.fn() };
  mockQueries.volunteer = { ...mockQueries.volunteer, isFetching: true };
  await mount();

  expect(action('Apply to be a guardian')).toBeUndefined();
  expect(action('Apply to volunteer')).toBeUndefined();
  expect(action('Apply as an organization')).toBeDefined();
  const retry = action('Retry roles and applications');
  act(() => { retry.props.onPress(); });
  expect(mockQueries.guardian.refetch).toHaveBeenCalledTimes(1);
});


test('the public Profile entry renders the redesigned tab and leaves account details on their own path', async () => {
  mockAction = undefined;
  await mount(Profile);
  expect(tree.root.findByType('Redirect').props.href.params.tab).toBe('profile');
  expect(action('Apply to be a guardian')).toBeUndefined();
});

test('the Profile sign-out path opens confirmation and can go back without signing out', async () => {
  mockAction = 'sign-out';
  await mount();
  const buttons = tree.root.findAllByType(Pressable);
  const findButton = text => buttons.find(button => button.findAll(node => node.props.children === text).length > 0);
  expect(findButton('Sign out')).toBeDefined();
  expect(tree.root.findAll(node => node.props.children === 'Signing out clears unsubmitted role applications. A report in progress stays active.').length).toBeGreaterThan(0);
  act(() => findButton('Stay signed in').props.onPress());
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('closing Account after returning from a role form cannot reopen a guest screen', async () => {
  mockStackIndex = 0;
  mockAction = undefined;
  await mount();
  act(() => action('Done').props.onPress());
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/(online)/home', params: { tab: 'profile' } });
  expect(mockBack).not.toHaveBeenCalled();
});

test('Account keeps independent tabs open and locks documents again when switched away', async () => {
  await mount();
  const tab = label => tree.root.findAllByType(Pressable).find(button =>
    button.props.accessibilityRole === 'tab' && button.props.accessibilityLabel === label);
  act(() => tab('Account').props.onPress());
  act(() => action('Personal details').props.onPress());
  expect(tab('Details').props.accessibilityState.selected).toBe(true);
  expect(tab('Applications')).toBeDefined();

  act(() => tab('Account').props.onPress());
  act(() => action('Protected documents').props.onPress());
  expect(tree.root.findAllByType(ProtectedDocuments)).toHaveLength(1);
  act(() => tab('Details').props.onPress());
  expect(tree.root.findAllByType(ProtectedDocuments)).toHaveLength(0);
  expect(tab('Documents')).toBeDefined();

  const close = tree.root.findAllByType(Pressable).find(button =>
    button.props.accessibilityLabel === 'Close Personal details');
  act(() => close.props.onPress());
  expect(tab('Details')).toBeUndefined();
  expect(tab('Account').props.accessibilityState.selected).toBe(true);
  expect(mockBack).not.toHaveBeenCalled();
});

test('Back from a reapplication returns to its existing status screen', async () => {
  let exit;
  function Reapplication() {
    exit = useRoleApplicationExit('status', 'volunteer-kyc', false, '/(online)/volunteer-status');
    return null;
  }
  await mount(Reapplication);
  act(() => exit.requestLeave());
  expect(mockDismissTo).toHaveBeenCalledWith('/(online)/volunteer-status');
});

test('Organization status only offers Alerts for the approved organization authorized to receive them', async () => {
  mockQueries.organization = ready({ organization: { id: 17, name: 'Test organization', stage: 'approved' } });
  mockQueries['organization-alert-access'] = ready({ can_receive_alerts: true, organization: { id: 18 } });
  await mount(OrganizationStatus);
  expect(action('Open Organization alerts')).toBeUndefined();

  mockQueries['organization-alert-access'] = ready({ can_receive_alerts: true, organization: { id: 17 } });
  await act(async () => { tree.update(<OrganizationStatus />); });
  act(() => action('Open Organization alerts').props.onPress());
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(online)/organization-alerts',
    params: { organization: '17' },
  });
});


test.each([GuardianStatus, VolunteerStatus, OrganizationStatus])('%p Back restores Role applications when opened directly', async Screen => {
  mockCanGoBack = false;
  await mount(Screen);
  const back = tree.root.findAllByType(Pressable).find(button => button.props.accessibilityLabel === 'Back');
  act(() => back.props.onPress());
  expect(mockReplace).toHaveBeenCalledWith({
    pathname: '/(online)/account-details',
    params: { action: 'applications' },
  });
  expect(mockBack).not.toHaveBeenCalled();
});

test('status Back preserves the previous screen when there is navigation history', async () => {
  await mount(GuardianStatus);
  const back = tree.root.findAllByType(Pressable).find(button => button.props.accessibilityLabel === 'Back');
  act(() => back.props.onPress());
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockReplace).not.toHaveBeenCalled();
});


test('a rejected Guardian application shows the decision and reopens the form', async () => {
  mockQueries.guardian = ready({
    is_approved: false, application_status: 'rejected', rejection_reason: 'Send the current certificate.',
  });
  await mount(GuardianStatus);
  expect(tree.root.findAllByType(Text).some(text => text.props.children === 'Send the current certificate.')).toBe(true);
  expect(action('Open Guardian alerts')).toBeUndefined();
  act(() => action('Apply again').props.onPress());
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(auth)/(profile-forms)/guardian', params: { from: 'status' },
  });
});

test.each([
  ['guardian', 'guardian'], ['volunteer-kyc', 'volunteer'], ['organization', 'organization'],
])('leaving %s preserves cached roles, submitting refreshes only its own status', async (role, key) => {
  let exit;
  function Application() {
    exit = useRoleApplicationExit('profile', role, false);
    return null;
  }
  await mount(Application);
  act(() => exit.leave());
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockDismissTo).not.toHaveBeenCalled();
  expect(mockClient.invalidateQueries).not.toHaveBeenCalled();
  act(() => exit.submitted());
  expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(1);
  expect(mockClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['profile', key, 1] });
});
