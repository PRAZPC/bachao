import React from 'react';
import { act, create } from 'react-test-renderer';
import { Pressable } from 'react-native';
import { TrackingPanel } from '../reporting/TrackingPanel';

jest.mock('../reporting/ReportSheet', () => ({ TrackingDrawer: 'TrackingDrawer' }));
jest.mock('../reporting/TrackingProgress', () => ({ TrackingProgress: 'TrackingProgress' }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));

test('a responder with missing details retains the helpline and shows a real unverified status', () => {
  const onCall = jest.fn();
  let tree;
  act(() => {
    tree = create(<TrackingPanel
      bottom={0} reduced onHeightChange={() => {}} step="on_the_way"
      connection="connected" restored={false} lastPosition={false} rechecking={false}
      reference="demo-report" category="Medical" responder={{ name: null, role: null, verified: false }}
      emergencyNumber="102" onCall={onCall} onSafe={() => {}} onBack={() => {}} onRetry={() => {}}
    />);
  });
  const output = JSON.stringify(tree.toJSON());
  for (const text of ['Vehicle not provided', 'Qualification not provided', 'Unverified', 'No direct number for this responder.']) {
    expect(output).toContain(text);
  }
  const call = tree.root.findAllByType(Pressable).find(button =>
    button.findAll(node => node.props.children === 'Call 102').length > 0);
  act(() => call.props.onPress());
  expect(onCall).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
