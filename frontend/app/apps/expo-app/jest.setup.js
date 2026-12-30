jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// React 19's test renderer exposes the inner Pressable rather than its memo wrapper.
jest.mock('react-native/Libraries/Components/Pressable/Pressable', () => ({ default: 'Pressable' }));
require('react-native-gesture-handler/jestSetup');
