import React from 'react';
import { Animated, Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import Verification from '../../app/(auth)/otp-verify';
import RolePicker from '../../app/(auth)/user-type-select';
import RegistrationDraft from '../../app/services/registrationDraft';
import { UserService } from '../../app/services/api';

let mockParams;
const mockRouter = {
  push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(),
};
jest.mock('expo-router', () => ({
  Redirect: 'Redirect',
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('../onboarding/EntryButton', () => ({ EntryButton: 'EntryButton' }));
jest.mock('../ui', () => ({
  AppBar: 'AppBar', Button: 'Button', Card: 'Card', ProgressBars: 'ProgressBars',
}));
jest.mock('../../app/services/api', () => ({ UserService: { verifyPhone: jest.fn(), registerStep1: jest.fn() } }));
jest.mock('../../app/services/registrationDraft', () => ({
  __esModule: true,
  default: { start: jest.fn(), clear: jest.fn(), hasSession: jest.fn() },
}));

let tree;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { phoneNumber: 'test-phone' };
  RegistrationDraft.hasSession.mockReturnValue(true);
  mockRouter.canGoBack.mockReturnValue(true);
  jest.spyOn(Animated, 'timing').mockReturnValue({ start: jest.fn(), stop: jest.fn() });
});
afterEach(() => {
  if (tree) act(() => { tree.unmount(); });
  tree = undefined;
  jest.restoreAllMocks();
});

function mount(screen) {
  act(() => { tree = create(screen); });
}
function enterCode() {
  for (const [index, digit] of [...'246810'].entries()) {
    act(() => { tree.root.findAllByType(TextInput)[index].props.onChangeText(digit); });
  }
}
function verifyButton() {
  return tree.root.findByType('EntryButton').props;
}

test('a rejected code clears the inputs and a corrected code can complete sign-in', async () => {
  UserService.verifyPhone.mockRejectedValueOnce({ statusCode: 400 })
    .mockResolvedValueOnce({ is_new_user: false });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  mount(<Verification />);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  log.mockRestore();
  expect(tree.root.findAllByType(TextInput).map(input => input.props.value))
    .toEqual(['', '', '', '', '', '']);
  expect(verifyButton().disabled).toBe(true);
  expect(mockRouter.replace).not.toHaveBeenCalled();

  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(RegistrationDraft.clear).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/(online)/home');
});

test('two taps during verification start one session and open Documents once', async () => {
  let finish;
  UserService.verifyPhone.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  mount(<Verification />);
  enterCode();
  const submit = verifyButton().onPress;
  await act(async () => {
    const first = submit();
    const second = submit();
    finish({ is_new_user: true, session_id: 'session-a' });
    await Promise.all([first, second]);
  });
  expect(UserService.verifyPhone).toHaveBeenCalledTimes(1);
  expect(RegistrationDraft.start).toHaveBeenCalledWith('test-phone', 'session-a');
  expect(mockRouter.push.mock.calls).toEqual([['/(auth)/document-upload']]);
});

test('verification without a registration session leaves retry available', async () => {
  UserService.verifyPhone.mockResolvedValueOnce({ is_new_user: true });
  mount(<Verification />);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(RegistrationDraft.start).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(verifyButton().disabled).toBe(false);
});

test('pasting a full code fills all six cells', () => {
  mount(<Verification />);
  act(() => { tree.root.findAllByType(TextInput)[2].props.onChangeText('246810'); });
  expect(tree.root.findAllByType(TextInput).map(input => input.props.value).join('')).toBe('246810');
  expect(verifyButton().disabled).toBe(false);
});

test('explicit sign-up starts a new registration through the existing registration endpoint', async () => {
  mockParams.intent = 'sign-up';
  UserService.registerStep1.mockResolvedValueOnce({ session_id: 'sign-up-session' });
  mount(<Verification />);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).not.toHaveBeenCalled();
  expect(UserService.registerStep1).toHaveBeenCalledWith({ phone_number: 'test-phone', otp: 246810 });
  expect(RegistrationDraft.start).toHaveBeenCalledWith('test-phone', 'sign-up-session');
  expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/document-upload');
});

test.each([
  ['Citizen', 'civilian'],
  ['Guardian', 'guardian'],
  ['Volunteer', 'volunteer-kyc'],
  ['Organization', 'organization'],
])('%s opens its own form with one tap and ignores an immediate second tap', (label, route) => {
  mount(<RolePicker />);
  const card = tree.root.findAllByType('Card').find(item =>
    item.findAllByType(Text).some(text => text.props.children === label));
  expect(card).toBeDefined();
  act(() => { card.props.onPress(); card.props.onPress(); });
  expect(mockRouter.push.mock.calls).toEqual([[`/(auth)/(profile-forms)/${route}`]]);
});

test('Back from role selection returns to the existing document screen', () => {
  mount(<RolePicker />);
  act(() => { tree.root.findByType('AppBar').props.onBack(); });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test('role selection without a session routes to the document recovery screen', () => {
  RegistrationDraft.hasSession.mockReturnValue(false);
  mount(<RolePicker />);
  expect(tree.root.findByType('Redirect').props.href).toBe('/(auth)/document-upload');
  expect(tree.root.findAllByType('Card')).toHaveLength(0);
});
