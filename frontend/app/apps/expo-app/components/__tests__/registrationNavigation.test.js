import React from 'react';
import { Animated, Pressable, Text, TextInput } from 'react-native';
import { act, create } from 'react-test-renderer';
import * as ImagePicker from 'expo-image-picker';
import DocumentUpload from '../../app/(auth)/document-upload';
import { DrawerTabs } from '../ui/DrawerTabs';
import { VerificationHeader } from '../auth/VerificationHeader';
import Verification from '../../app/(auth)/otp-verify';
import RolePicker from '../../app/(auth)/user-type-select';
import RegistrationDraft from '../../app/services/registrationDraft';
import { UserService } from '../../app/services/api';

let mockParams;
const mockRouter = {
  push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(),
};
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  Redirect: 'Redirect',
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));


jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => true }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('../auth/IdentityPhotoSlot', () => ({ IdentityPhotoSlot: 'IdentityPhotoSlot' }));
jest.mock('../auth/PhotoSourceDialog', () => ({ PhotoSourceDialog: 'PhotoSourceDialog' }));
jest.mock('../profile/AccountRoleCard', () => ({ AccountRoleCard: 'AccountRoleCard' }));
jest.mock('../onboarding/EntryButton', () => ({ EntryButton: 'EntryButton' }));
jest.mock('../ui', () => ({
  AppBar: 'AppBar', Button: 'Button', Card: 'Card', ProgressBars: 'ProgressBars',
}));
jest.mock('../../app/services/api', () => ({ UserService: { requestPhoneCode: jest.fn(), verifyPhone: jest.fn(), registerStep1: jest.fn() } }));
jest.mock('../../app/services/registrationDraft', () => ({
  __esModule: true,
  default: { startVerified: jest.fn().mockResolvedValue(undefined), clear: jest.fn(), hasSession: jest.fn(),
    getPhotos: jest.fn(), selectPhoto: jest.fn() },
}));

let tree;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { phoneNumber: 'test-phone' };
  UserService.requestPhoneCode.mockResolvedValue({
    challenge_id: 'challenge-a', retry_after_seconds: 30, expires_in_seconds: 300,
  });
  RegistrationDraft.hasSession.mockReturnValue(true);
  mockRouter.canGoBack.mockReturnValue(true);
  jest.spyOn(Animated, 'timing').mockReturnValue({ start: jest.fn(), stop: jest.fn() });
});
afterEach(() => {
  if (tree) act(() => { tree.unmount(); });
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function mount(screen) {
  act(() => { tree = create(screen); });
}
function enterCode() {
  act(() => { tree.root.findByType(TextInput).props.onChangeText('246810'); });
}
function verifyButton() {
  return tree.root.findByType('EntryButton').props;
}

test('a rejected code clears the inputs and a corrected code can complete sign-in', async () => {
  UserService.verifyPhone.mockRejectedValueOnce({ statusCode: 400 })
    .mockResolvedValueOnce({ is_new_user: false });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => { mount(<Verification />); });
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  log.mockRestore();
  expect(tree.root.findByType(TextInput).props.value).toBe('');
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
  await act(async () => { mount(<Verification />); });
  enterCode();
  const submit = verifyButton().onPress;
  await act(async () => {
    const first = submit();
    const second = submit();
    finish({ is_new_user: true, session_id: 'session-a' });
    await Promise.all([first, second]);
  });
  expect(UserService.verifyPhone).toHaveBeenCalledTimes(1);
  expect(RegistrationDraft.startVerified).toHaveBeenCalledWith('test-phone', 'session-a', undefined);
  expect(mockRouter.push.mock.calls).toEqual([['/(auth)/document-upload']]);
});

test('verification without a registration session leaves retry available', async () => {
  UserService.verifyPhone.mockResolvedValueOnce({ is_new_user: true });
  await act(async () => { mount(<Verification />); });
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(RegistrationDraft.startVerified).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(verifyButton().disabled).toBe(false);
});

test('rapid typing stays in one native field and fills all six visible cells', async () => {
  await act(async () => { mount(<Verification />); });
  const input = tree.root.findByType(TextInput);
  expect(input.props.accessibilityLabel).toBe('Verification code');
  act(() => {
    for (const value of ['2', '24', '246', '2468', '24681', '246810']) {
      input.props.onChangeText(value);
    }
  });
  expect(input.props.value).toBe('246810');
  const shown = tree.root.findAllByType(Text).map(text => text.props.children)
    .filter(text => typeof text === 'string' && /^\d$/.test(text));
  expect(shown).toEqual(['2', '4', '6', '8', '1', '0']);
  expect(verifyButton().disabled).toBe(false);
});

test('pasting a formatted code keeps six digits and deleting one disables verification', async () => {
  await act(async () => { mount(<Verification />); });
  const input = tree.root.findByType(TextInput);
  act(() => { input.props.onChangeText('246 810'); });
  expect(input.props.value).toBe('246810');
  expect(verifyButton().disabled).toBe(false);
  act(() => { input.props.onChangeText('24681'); });
  expect(verifyButton().disabled).toBe(true);
});

test('explicit sign-up starts a new registration through the existing registration endpoint', async () => {
  mockParams.intent = 'sign-up';
  UserService.registerStep1.mockResolvedValueOnce({ session_id: 'sign-up-session' });
  await act(async () => { mount(<Verification />); });
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).not.toHaveBeenCalled();
  expect(UserService.registerStep1).toHaveBeenCalledWith({ phone_number: 'test-phone', otp: 246810, challenge_id: 'challenge-a' });
  expect(RegistrationDraft.startVerified).toHaveBeenCalledWith('test-phone', 'sign-up-session', undefined);
  expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/document-upload');
});

test.each([
  ['Citizen', 'civilian'],
  ['Guardian', 'guardian'],
  ['Volunteer', 'volunteer-kyc'],
  ['Organization', 'organization'],
])('%s opens its own form with one tap and ignores an immediate second tap', (label, route) => {
  mount(<RolePicker />);
  const card = tree.root.findAllByType(Pressable).find(item => item.props.accessibilityLabel === label);
  expect(card).toBeDefined();
  act(() => { card.props.onPress(); card.props.onPress(); });
  expect(mockRouter.push.mock.calls).toEqual([[`/(auth)/(profile-forms)/${route}`]]);
});

test('Back from role selection returns to the existing document screen', () => {
  mount(<RolePicker />);
  act(() => { tree.root.findByType(VerificationHeader).props.onBack(); });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockRouter.push).not.toHaveBeenCalled();
});

test('role selection without a session routes to the document recovery screen', () => {
  RegistrationDraft.hasSession.mockReturnValue(false);
  mount(<RolePicker />);
  expect(tree.root.findByType('Redirect').props.href).toBe('/(auth)/document-upload');
  expect(tree.root.findAllByType(Pressable)).toHaveLength(0);
});


test('registration photo tabs retain each attachment and require all three before continuing', async () => {
  mockParams = {};
  const photos = { citizenshipFront: null, citizenshipBack: null, photo: null };
  RegistrationDraft.getPhotos.mockReturnValue(photos);
  RegistrationDraft.selectPhoto.mockImplementation(key => uri => {
    photos[key] = uri;
    return { ...photos };
  });
  const tabs = () => tree.root.findByType(DrawerTabs).props;
  const slot = () => tree.root.findByType('IdentityPhotoSlot').props;
  const choose = async uri => {
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri, mimeType: 'image/png' }] });
    act(() => slot().onPress());
    await act(async () => { await tree.root.findByType('PhotoSourceDialog').props.onGallery(); });
  };
  mount(<DocumentUpload />);
  expect(verifyButton().disabled).toBe(true);
  await choose('file:///front.png');
  act(() => tabs().onSelect('photo'));
  await choose('file:///selfie.png');
  act(() => tabs().onSelect('citizenshipFront'));
  expect(slot().uri).toBe('file:///front.png');
  expect(verifyButton().disabled).toBe(true);

  act(() => tabs().onSelect('citizenshipBack'));
  await choose('file:///back.png');
  expect(verifyButton().disabled).toBe(false);
  act(() => verifyButton().onPress());
  expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/profile-setup');
});

function deliveryButton(label) {
  return tree.root.findAllByType(Pressable).find(button =>
    button.findAllByType(Text).some(text => text.props.children === label)
  );
}

test('a failed initial send stays on Verify and Send again requests a challenge', async () => {
  UserService.requestPhoneCode.mockRejectedValueOnce(new Error('Unavailable'));
  await act(async () => { mount(<Verification />); });
  expect(tree.root.findByType(TextInput).props.editable).toBe(true);
  expect(verifyButton().title).toBe('Send again');
  expect(verifyButton().disabled).toBe(false);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).not.toHaveBeenCalled();
  expect(tree.root.findByType(TextInput).props.value).toBe('246810');
  expect(verifyButton().title).toBe('Verify');
  expect(UserService.requestPhoneCode).toHaveBeenCalledTimes(2);
  expect(deliveryButton('Resend code in 0:30').props.disabled).toBe(true);
});

test('typing while the initial request is pending keeps the input mounted and verification gated', async () => {
  let resolve;
  UserService.requestPhoneCode.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await act(async () => { mount(<Verification />); });
  const field = tree.root.findByType(TextInput);
  expect(field.props.editable).toBe(true);
  enterCode();
  expect(verifyButton().disabled).toBe(true);
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).not.toHaveBeenCalled();
  await act(async () => { resolve({ challenge_id: 'first', retry_after_seconds: 30, expires_in_seconds: 300 }); });
  expect(tree.root.findByType(TextInput)).toBe(field);
  expect(field.props.value).toBe('246810');
  expect(verifyButton().disabled).toBe(false);
});

test('connection failure leaves an editable field and one clear retry action', async () => {
  UserService.requestPhoneCode.mockRejectedValueOnce({ statusCode: 0 });
  await act(async () => { mount(<Verification />); });
  expect(tree.root.findByType(TextInput).props.editable).toBe(true);
  expect(tree.root.findByProps({ accessibilityRole: 'alert' }).props.children).toContain('Can’t reach Bachao');
  expect(verifyButton().title).toBe('Send again');
  expect(deliveryButton('Send again')).toBeUndefined();
});

test('resend unlocks at the deadline and only the new challenge is verified', async () => {
  jest.useFakeTimers();
  UserService.requestPhoneCode.mockResolvedValueOnce({
    challenge_id: 'first', retry_after_seconds: 30, expires_in_seconds: 300,
  }).mockResolvedValueOnce({
    challenge_id: 'resend', retry_after_seconds: 30, expires_in_seconds: 300,
  });
  UserService.verifyPhone.mockResolvedValueOnce({ is_new_user: false });
  await act(async () => { mount(<Verification />); });
  act(() => { jest.advanceTimersByTime(29_000); });
  expect(deliveryButton('Resend code in 0:01').props.disabled).toBe(true);
  act(() => { jest.advanceTimersByTime(1_000); });
  await act(async () => { await deliveryButton('Resend code').props.onPress(); });
  expect(deliveryButton('Resend code in 0:30').props.disabled).toBe(true);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).toHaveBeenCalledWith('test-phone', 246810, 'resend');
});

test('an expired challenge requires a fresh send before verification', async () => {
  jest.useFakeTimers();
  await act(async () => { mount(<Verification />); });
  act(() => { jest.advanceTimersByTime(300_000); });
  expect(verifyButton().title).toBe('Send a new code');
  expect(verifyButton().disabled).toBe(false);
  enterCode();
  await act(async () => { await verifyButton().onPress(); });
  expect(UserService.verifyPhone).not.toHaveBeenCalled();
  expect(UserService.requestPhoneCode).toHaveBeenCalledTimes(2);
  expect(tree.root.findByType(TextInput).props.value).toBe('');
  expect(deliveryButton('Resend code in 0:30').props.disabled).toBe(true);
});
