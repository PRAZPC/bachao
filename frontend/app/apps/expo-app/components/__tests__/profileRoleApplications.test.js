import { Pressable } from 'react-native';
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
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => mockClient,
  useQuery: ({ queryKey }) => mockQueries[queryKey[1]],
}));
jest.mock('../ui', () => ({
  AppBar: 'AppBar', Button: 'Button', Card: 'Card', Row: 'Row', StatusChip: 'StatusChip',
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

function row(title) {
  return tree.root.findAllByType('Row').find(node => node.props.title === title);
}

test.each([
  ['Apply to be a guardian', 'guardian'],
  ['Apply to volunteer', 'volunteer-kyc'],
  ['Apply as an organization', 'organization'],
])('%s opens the matching form from Profile', async (title, form) => {
  await mount();
  act(() => { row(title).props.onPress(); });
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

  expect(row('Guardian application status').props.subtitle).toBe('Pending approval');
  expect(row('Apply to be a guardian')).toBeUndefined();
  expect(row('Apply to volunteer')).toBeUndefined();
  expect(row('Apply as an organization')).toBeUndefined();
  act(() => { row('View volunteer application').props.onPress(); });
  act(() => { row('View organization status').props.onPress(); });
  expect(mockPush.mock.calls).toEqual([
    ['/(online)/volunteer-status'],
    ['/(online)/organization-status'],
  ]);
});

test('a failed or refreshing lookup does not offer a new application', async () => {
  mockQueries.guardian = { isError: true, refetch: jest.fn() };
  mockQueries.volunteer = { ...mockQueries.volunteer, isFetching: true };
  await mount();

  expect(row('Apply to be a guardian')).toBeUndefined();
  expect(row('Apply to volunteer')).toBeUndefined();
  expect(row('Apply as an organization')).toBeDefined();
  const retry = tree.root.findAllByType('Button').find(
    node => node.props.label === 'Retry roles and applications',
  );
  act(() => { retry.props.onPress(); });
  expect(mockQueries.guardian.refetch).toHaveBeenCalledTimes(1);
});


test('the public Profile entry renders the redesigned tab and leaves account details on their own path', async () => {
  mockAction = undefined;
  await mount(Profile);
  expect(tree.root.findByType('Redirect').props.href.params.tab).toBe('profile');
  expect(row('Guardian')).toBeUndefined();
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
