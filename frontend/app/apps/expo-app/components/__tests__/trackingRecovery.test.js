import { startSOSStatusPolling } from '../../app/services/sosStatusPoller';
import { homeMapUpdate } from '../../app/services/homeMapHtml';

const status = { reference: 'test-report', status: 'in_progress' };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function flush() {
  await Promise.resolve();
}

async function nextPoll(ms) {
  jest.advanceTimersByTime(ms);
  await flush();
}

test('two minutes without a valid status keeps the last report and marks progress stale until a valid update', async () => {
  const fetchStatus = jest.fn().mockResolvedValueOnce(status).mockRejectedValue(new Error('offline'));
  const onStatus = jest.fn();
  const onConnection = jest.fn();
  const stop = startSOSStatusPolling({ reference: status.reference, fetchStatus, onStatus, onConnection, intervalMs: 30000 });
  await flush();
  expect(onConnection).toHaveBeenLastCalledWith('connected');

  for (let i = 0; i < 3; i++) await nextPoll(30000);
  expect(onConnection).toHaveBeenLastCalledWith('retrying');
  await nextPoll(30000);
  expect(onConnection).toHaveBeenLastCalledWith('stale');
  expect(onStatus).toHaveBeenCalledTimes(1);

  fetchStatus.mockResolvedValueOnce(status);
  await nextPoll(30000);
  expect(onConnection).toHaveBeenLastCalledWith('connected');
  expect(onStatus).toHaveBeenCalledTimes(2);
  stop();
});

test('the map payload preserves the stale marker flag and the last confirmed position', () => {
  const update = homeMapUpdate({
    point: null, bottom: 100, activity: false, reducedMotion: false, recenter: 0,
    tracking: { reference: status.reference, stale: true, point: null, guardian: { lat: 27.71, lng: 85.31 }, route: [] },
  });
  expect(update).toContain('"stale":true');
  expect(update).toContain('"lat":27.71');
});
