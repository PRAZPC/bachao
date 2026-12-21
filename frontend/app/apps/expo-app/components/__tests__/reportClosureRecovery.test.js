import { act, create } from 'react-test-renderer';
import { BackHandler, Pressable } from 'react-native';
import ReporterTracking from '../ReporterTracking';
import { SOSService } from '../../app/services/api/sos.service';

jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { getSessionVersion: () => 1 },
}));
jest.mock('expo-router', () => ({ useFocusEffect: effect => require('react').useEffect(effect, [effect]) }));
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('expo-status-bar', () => ({ StatusBar: 'StatusBar' }));
jest.mock('../../app/services/api/sos.service', () => ({ SOSService: { markSafe: jest.fn() } }));
jest.mock('../../app/services/sosStatusPoller', () => ({ startSOSStatusPolling: () => () => {} }));
jest.mock('../home/HomeMap', () => ({ HomeMap: 'HomeMap' }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../reporting/TrackingProgress', () => ({ TrackingProgress: 'TrackingProgress' }));
jest.mock('../reporting/ReportSheet', () => ({ ReportSheet: 'ReportSheet', TrackingDrawer: 'TrackingDrawer' }));

test('a refused safety confirmation keeps the report in view and can be retried', async () => {
  const onDone = jest.fn();
  const remove = jest.fn();
  const addListener = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
  SOSService.markSafe
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ reference: 'test-report', status: 'resolved' });
  let tree;
  const button = label => tree.root.findAllByType(Pressable).find(node =>
    node.findAll(child => child.props.children === label).length > 0);
  async function press(label) {
    const action = button(label);
    expect(action).toBeDefined();
    await act(async () => action.props.onPress());
  }
  try {
    await act(async () => {
      tree = create(<ReporterTracking reference="test-report" kindText="Medical" emergencyNumber="102"
        initialStatus={{ reference: "test-report", status: "in_progress", guardian: { stage: "arrived" } }}
        onDone={onDone} onMapChange={() => {}} />);
    });
    await press('I’m safe now');
    await press('Yes, I’m safe');
    expect(JSON.stringify(tree.toJSON())).toContain('We couldn’t confirm you’re safe.');
    expect(JSON.stringify(tree.toJSON())).toContain('Your responder has arrived.');
    expect(tree.root.findByType('TrackingProgress').props.step).toBe('arrived');
    expect(button('Yes, I’m safe')).toBeUndefined();
    await press('Keep help coming');
    expect(button('Try again')).toBeUndefined();
    expect(onDone).not.toHaveBeenCalled();
    await press('I’m safe now');
    await press('Yes, I’m safe');
    await press('Try again');
    expect(JSON.stringify(tree.toJSON())).toContain('You’re marked safe.');
    expect(SOSService.markSafe).toHaveBeenCalledTimes(3);
  } finally {
    if (tree) await act(async () => tree.unmount());
    addListener.mockRestore();
  }
});
