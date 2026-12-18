import React from 'react';
import { act, create } from 'react-test-renderer';
import ActiveReporterSos from '../ActiveReporterSos';
import ActiveReportScreen from '../../app/(online)/active-report';
import ApiClient from '../../app/services/api/client';
import { SOSService } from '../../app/services/api/sos.service';

const mockFound = jest.fn();
const mockClose = jest.fn();
let mockParams = {};
jest.mock('expo-router', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
  useLocalSearchParams: () => mockParams,
  Redirect: 'Redirect',
}));
jest.mock('../ui', () => ({ Button: 'Button' }));
jest.mock('../reporting/ReportSheet', () => ({ ReportSheet: 'ReportSheet' }));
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
  mockParams = {};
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
  await act(async () => { tree = create(<ActiveReporterSos online requested={report.reference} bottom={24} onFound={mockFound} onClose={mockClose} {...props} />); });
}

function buttons(label) {
  return tree.root.findAllByType('Button').filter(node => node.props.label === label);
}

test('the legacy URL keeps the exact reference and opens the Home map', async () => {
  mockParams = { reference: report.reference };
  await act(async () => { tree = create(<ActiveReportScreen />); });
  expect(tree.root.findByType('Redirect').props.href).toEqual({
    pathname: '/(online)/home',
    params: { tab: 'home', reportLink: '1', reference: report.reference },
  });
});

test('resume loads server status and gives it to the shared tracker', async () => {
  const status = { reference: report.reference, status: 'in_progress', guardian: null };
  SOSService.getActiveReport.mockResolvedValue(report);
  SOSService.getStatus.mockResolvedValue(status);
  await mount({ requested: report.reference });
  expect(SOSService.getStatus).toHaveBeenCalledTimes(1);
  expect(SOSService.getStatus).toHaveBeenCalledWith(report.reference);
  expect(mockFound).toHaveBeenCalledWith(report, status);
});

test.each([null, { ...report, reference: 'different-report' }])(
  'an unavailable or superseded reference never opens tracking',
  async active => {
    SOSService.getActiveReport.mockResolvedValue(active);
    await mount({ requested: report.reference });
    expect(SOSService.getStatus).not.toHaveBeenCalled();
    expect(mockFound).not.toHaveBeenCalled();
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

  expect(mockFound).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('no longer available');
});

test('offline report links are cancellable without requesting an active report', async () => {
  await mount({ online: false });
  expect(SOSService.getActiveReport).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Reconnect to check your report.');
  act(() => buttons('Back to Home')[0].props.onPress());
  expect(mockClose).toHaveBeenCalledTimes(1);
});

test('failed lookups retry the exact requested report', async () => {
  SOSService.getActiveReport.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValue(report);
  const status = { reference: report.reference, status: 'in_progress', guardian: null };
  SOSService.getStatus.mockResolvedValue(status);
  await mount();
  expect(mockFound).not.toHaveBeenCalled();
  await act(async () => buttons('Try again')[0].props.onPress());
  expect(mockFound).toHaveBeenCalledWith(report, status);
});
