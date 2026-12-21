import { act, create } from 'react-test-renderer';
import { BackHandler } from 'react-native';
import ReporterTracking from '../ReporterTracking';
import { startSOSStatusPolling } from '../../app/services/sosStatusPoller';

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
jest.mock('../../app/services/api/sos.service', () => ({ SOSService: {} }));
jest.mock('../../app/services/sosStatusPoller', () => ({
  ...jest.requireActual('../../app/services/sosStatusPoller'),
  startSOSStatusPolling: jest.fn(() => () => {}),
}));
jest.mock('../home/HomeMap', () => ({ HomeMap: 'HomeMap' }));
jest.mock('../home/HomeIcon', () => ({ HomeIcon: 'HomeIcon' }));
jest.mock('../reporting/TrackingProgress', () => ({ TrackingProgress: 'TrackingProgress' }));
jest.mock('../reporting/ReportSheet', () => ({ ReportSheet: 'ReportSheet', TrackingDrawer: 'TrackingDrawer' }));

test('an outage hides an expired responder position and its route without ending the report', async () => {
  jest.useFakeTimers();
  const listener = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  const mapChanged = jest.fn();
  const status = {
    reference: 'test-expiry',
    status: 'in_progress',
    latitude: 27.7,
    longitude: 85.3,
    guardian: {
      stage: 'accepted', latitude: 27.71, longitude: 85.31, position_age_s: 290,
      route: { points: [[27.71, 85.31], [27.7, 85.3]], distance_m: 1200, minutes: 4 },
    },
  };
  let screen;
  try {
    await act(async () => {
      screen = create(<ReporterTracking reference={status.reference} kindText="Medical" emergencyNumber="102"
        initialStatus={status} onMapChange={mapChanged} onDone={() => {}} />);
    });
    const poll = startSOSStatusPolling.mock.calls.at(-1)[0];
    act(() => poll.onConnection('stale'));
    expect(mapChanged.mock.calls.at(-1)[0]).toMatchObject({ guardian: { lat: 27.71, lng: 85.31 }, stale: true });
    act(() => jest.advanceTimersByTime(10000));
    expect(mapChanged.mock.calls.at(-1)[0]).toMatchObject({ point: { lat: 27.7, lng: 85.3 }, guardian: null, route: [] });
    const outage = JSON.stringify(screen.toJSON());
    expect(outage).toContain('The last responder location is over 5 minutes old.');
    expect(outage).toContain('Try again');
    expect(outage).toContain('Call 102');
    expect(outage).not.toContain('You’re marked safe.');
    act(() => {
      poll.onStatus({ ...status, guardian: { ...status.guardian, position_age_s: 3 } });
      poll.onConnection('connected');
    });
    expect(mapChanged.mock.calls.at(-1)[0]).toMatchObject({ guardian: { lat: 27.71, lng: 85.31 }, stale: false });
    act(() => poll.onConnection('unavailable'));
    expect(mapChanged.mock.calls.at(-1)[0]).toMatchObject({ guardian: null, route: [] });
    expect(JSON.stringify(screen.toJSON())).toContain('Report unavailable');
  } finally {
    if (screen) await act(async () => screen.unmount());
    listener.mockRestore();
    jest.useRealTimers();
  }
});
