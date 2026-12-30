window.matchMedia ??= () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
jest.mock('react-native-reanimated/src/layoutReanimation/web/domUtils', () => ({ configureWebLayoutAnimations: jest.fn() }));
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated/mock', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  return {
    ...mock,
    useSharedValue: value => require('react').useState(() => ({ value }))[0],
  };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// React 19's test renderer exposes the inner Pressable rather than its memo wrapper.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({
  default: ({ children, ...props }) => require('react').createElement(
    'Pressable',
    props,
    typeof children === 'function' ? children({ pressed: false }) : children,
  ),
}));
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }) => children,
}));
