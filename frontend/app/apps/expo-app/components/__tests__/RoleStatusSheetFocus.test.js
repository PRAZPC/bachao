import React from 'react';
import { Text, View } from 'react-native';
import { act, create } from 'react-test-renderer';
import { useIsFocused } from '@react-navigation/native';

import { RoleStatusSheet } from '../profile/RoleStatusSheet';

jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../reporting/ReportSheet', () => ({
  TrackingDrawer: ({ children }) => children,
}));

test('an application sheet only exposes its controls while focused', () => {
  const onBack = jest.fn();
  const sheet = <RoleStatusSheet title="Volunteer application" onBack={onBack}>
    <Text>Application decision</Text>
  </RoleStatusSheet>;

  useIsFocused.mockReturnValue(true);
  let tree;
  act(() => { tree = create(sheet); });
  const root = () => tree.root.findAllByType(View).find(view => view.props.accessibilityViewIsModal !== undefined);
  expect(root().props).toMatchObject({ pointerEvents: 'auto', accessibilityViewIsModal: true });

  useIsFocused.mockReturnValue(false);
  act(() => { tree.update(React.cloneElement(sheet)); });
  expect(root().props).toMatchObject({
    pointerEvents: 'none',
    accessibilityViewIsModal: false,
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
  expect(tree.root.findAllByType(Text).some(text => text.props.children === 'Application decision')).toBe(true);

  useIsFocused.mockReturnValue(true);
  act(() => { tree.update(React.cloneElement(sheet)); });
  expect(root().props).toMatchObject({
    pointerEvents: 'auto',
    accessibilityElementsHidden: false,
    importantForAccessibility: 'auto',
  });
  act(() => tree.unmount());
});
