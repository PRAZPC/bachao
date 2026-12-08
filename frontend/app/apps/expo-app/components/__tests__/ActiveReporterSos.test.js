import React from 'react';
import { act, create } from 'react-test-renderer';
import ActiveReporterSos from '../ActiveReporterSos';
import ApiClient from '../../app/services/api/client';
import { SOSService } from '../../app/services/api/sos.service';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
  useRouter: () => ({ push: mockPush }),
}));
jest.mock('../ui', () => ({ Card: 'Card', Button: 'Button', AppBar: 'AppBar' }));
jest.mock('../ReporterTracking', () => 'ReporterTracking');
jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { getSessionVersion: jest.fn(), subscribeSession: jest.fn() },
}));
jest.mock('../../app/services/api/sos.service', () => ({
  SOSService: { getActiveReport: jest.fn(), getStatus: jest.fn(), createSOS: jest.fn() },
}));

const report = { reference: 'report-a', type: 'Medical', status: 'active' };
const listeners = new Set();
let version;
let tree;

beforeEach(() => {
  jest.useFakeTimers();
  version = 1;
  ApiClient.getSessionVersion.mockImplementation(() => version);
  ApiClient.subscribeSession.mockImplementation(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  });
});

afterEach(async () => {
  try {
    if (tree) await act(async () => { tree.unmount(); });
    expect(SOSService.createSOS).not.toHaveBeenCalled();
  } finally {
    tree = undefined;
    listeners.clear();
    jest.useRealTimers();
    jest.resetAllMocks();
  }
});

async function mount(props = {}) {
  await act(async () => { tree = create(<ActiveReporterSos online {...props} />); });
}

function buttons(label) {
  return tree.root.findAllByType('Button').filter(node => node.props.label === label);
}

test('Home opens the confirmed reference and removes its shortcut after closure', async () => {
  SOSService.getActiveReport.mockResolvedValueOnce(report).mockResolvedValue(null);
  await mount();
  expect(buttons('Resume tracking')).toHaveLength(1);
  act(() => { buttons('Resume tracking')[0].props.onPress(); });
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/(online)/active-report', params: { reference: report.reference },
  });
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(buttons('Resume tracking')).toHaveLength(0);
});

test('resume loads server status and gives it to the shared tracker', async () => {
  const status = { reference: report.reference, status: 'in_progress', guardian: null };
  SOSService.getActiveReport.mockResolvedValue(report);
  SOSService.getStatus.mockResolvedValue(status);
  await mount({ requested: report.reference });
  expect(SOSService.getStatus).toHaveBeenCalledTimes(1);
  expect(SOSService.getStatus).toHaveBeenCalledWith(report.reference);
  const tracker = tree.root.findByType('ReporterTracking');
  expect(tracker.props.reference).toBe(report.reference);
  expect(tracker.props.initialStatus).toEqual(status);
});

test.each([null, { ...report, reference: 'different-report' }])(
  'an unavailable or superseded reference never opens tracking',
  async active => {
    SOSService.getActiveReport.mockResolvedValue(active);
    await mount({ requested: report.reference });
    expect(SOSService.getStatus).not.toHaveBeenCalled();
    expect(tree.root.findAllByType('ReporterTracking')).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).toContain('no longer available');
  },
);

test('a status response arriving after an account change cannot reopen the old report', async () => {
  let finish;
  SOSService.getActiveReport.mockResolvedValueOnce(report).mockResolvedValue(null);
  SOSService.getStatus.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await mount({ requested: report.reference });
  expect(SOSService.getStatus).toHaveBeenCalledWith(report.reference);

  await act(async () => {
    version += 1;
    [...listeners].forEach(listener => listener());
  });
  await act(async () => { finish({ reference: report.reference, status: 'active' }); });

  expect(tree.root.findAllByType('ReporterTracking')).toHaveLength(0);
  expect(JSON.stringify(tree.toJSON())).toContain('no longer available');
});

test('offline Home makes no active report request and offers no online shortcut', async () => {
  await mount({ online: false });
  expect(SOSService.getActiveReport).not.toHaveBeenCalled();
  expect(buttons('Resume tracking')).toHaveLength(0);
});
