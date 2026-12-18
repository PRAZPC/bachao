import { Pressable, Text } from 'react-native';
import React from 'react';
import { act, create } from 'react-test-renderer';
import AccountDetails from '../../app/(online)/account-details';
import Profile from '../../app/(online)/profile';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockAction;
const mockQueries = {};
const mockClient = { invalidateQueries: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, canGoBack: () => true, back: mockBack }),
  useLocalSearchParams: () => ({ action: mockAction }),
  Redirect: 'Redirect',
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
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
  Object.assign(mockQueries, {
    user: ready({ id: 1, name: 'Test user', role: 'user' }),
    guardian: ready(null),
    volunteer: ready({ volunteer: null }),
    organization: ready({ organization: null }),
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
  expect(action('Apply to be a guardian')).toBeUndefined();
  expect(action('Apply to volunteer')).toBeUndefined();
  expect(action('Apply as an organization')).toBeUndefined();
  act(() => { action('View volunteer application').props.onPress(); });
  act(() => { action('View organization status').props.onPress(); });
  expect(mockPush.mock.calls).toEqual([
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
  act(() => findButton('Stay signed in').props.onPress());
  expect(mockBack).toHaveBeenCalledTimes(1);
});
