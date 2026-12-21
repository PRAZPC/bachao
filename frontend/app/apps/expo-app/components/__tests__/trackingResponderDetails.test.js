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
      reference="demo-report" responder={{ name: null, role: null, verified: false }}
      emergencyNumber="102" onCall={onCall} onSafe={() => {}} onBack={() => {}} onRetry={() => {}}
    />);
  });
  const output = JSON.stringify(tree.toJSON());
  for (const text of ['Vehicle not provided', 'Qualification not provided', 'Assignment reason not provided.', 'Unverified', 'No direct number for this responder.']) {
    expect(output).toContain(text);
  }
  const call = tree.root.findAllByType(Pressable).find(button =>
    button.findAll(node => node.props.children === 'Call 102').length > 0);
  act(() => call.props.onPress());
  expect(onCall).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});


test('response details show the opt-in call while retaining the emergency number', () => {
  const onCall = jest.fn();
  const onCallResponder = jest.fn();
  let tree;
  act(() => {
    tree = create(<TrackingPanel
      bottom={0} reduced onHeightChange={() => {}} step="on_the_way"
      connection="connected" restored={false} lastPosition={false} rechecking={false}
      reference="fixture-report"
      responder={{ name: 'Test guardian', role: 'First aid', verified: true,
        vehicle: 'Response car', plate: 'QA 123', assignmentReason: 'This guardian accepted your report.' }}
      emergencyNumber="102" onCall={onCall} onCallResponder={onCallResponder}
      onSafe={() => {}} onBack={() => {}} onRetry={() => {}}
    />);
  });
  expect(JSON.stringify(tree.toJSON())).toContain('QA 123');
  const button = label => tree.root.findAllByType(Pressable).find(item =>
    item.findAll(node => node.props.children === label).length > 0);
  act(() => button('Call responder').props.onPress());
  expect(onCallResponder).toHaveBeenCalledTimes(1);
  act(() => button('Call 102').props.onPress());
  expect(onCall).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
