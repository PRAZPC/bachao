const mockDisk = new Map();
const mockGetToken = jest.fn();
const mockRead = jest.fn();
const mockWrite = jest.fn();

jest.mock('../../app/services/api/client', () => ({
  __esModule: true,
  default: { getToken: mockGetToken },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: mockRead, setItem: mockWrite },
}));

function loadStorage() {
  return require('../../app/services/smsHandoffStorage');
}

// Synthetic tokens exercise local account selection. Gateway checks are separate.
function tokenFor(sub, iat = 1) {
  const payload = Buffer.from(JSON.stringify({ sub, iat })).toString('base64')
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `header.${payload}.signature`;
}

beforeEach(() => {
  jest.resetModules();
  jest.resetAllMocks();
  mockDisk.clear();
  mockRead.mockImplementation(async key => mockDisk.get(key) ?? null);
  mockWrite.mockImplementation(async (key, value) => { mockDisk.set(key, value); });
});

test('a fresh module and renewed session recover the latest packet for the same reporter', async () => {
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  const first = loadStorage();
  await first.rememberSmsHandoff('first-packet');
  await first.rememberSmsHandoff('latest-packet');

  jest.resetModules();
  mockGetToken.mockResolvedValue(tokenFor('reporter-a', 2));
  expect(await loadStorage().readSmsHandoff()).toBe('latest-packet');
});

test('switching accounts keeps each reporter’s packet separate', async () => {
  const storage = loadStorage();
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  await storage.rememberSmsHandoff('packet-a');

  mockGetToken.mockResolvedValue(tokenFor('reporter-b'));
  expect(await storage.readSmsHandoff()).toBeNull();
  await storage.rememberSmsHandoff('packet-b');
  expect(await storage.readSmsHandoff()).toBe('packet-b');

  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  expect(await storage.readSmsHandoff()).toBe('packet-a');
});

test.each([null, 'malformed', tokenFor('')])(
  'a missing or unusable identity never reads or writes a packet',
  async token => {
    mockGetToken.mockResolvedValue(token);
    const storage = loadStorage();
    await storage.rememberSmsHandoff('private-packet');
    expect(await storage.readSmsHandoff()).toBeNull();
    expect(mockRead).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  },
);

test('signing out while the storage read is pending discards its result', async () => {
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  mockRead.mockImplementationOnce(async () => {
    mockGetToken.mockResolvedValue(null);
    return 'packet-a';
  });
  expect(await loadStorage().readSmsHandoff()).toBeNull();
  expect(mockRead).toHaveBeenCalledTimes(1);
});

test('storage failures allow handoff to continue and leave recovery empty', async () => {
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  mockWrite.mockRejectedValueOnce(new Error('storage unavailable'));
  mockRead.mockRejectedValueOnce(new Error('storage unavailable'));
  const storage = loadStorage();
  await expect(storage.rememberSmsHandoff('packet')).resolves.toBeUndefined();
  await expect(storage.readSmsHandoff()).resolves.toBeNull();
  expect(mockWrite).toHaveBeenCalledTimes(1);
  expect(mockRead).toHaveBeenCalledTimes(1);
});

test('reporting a send survives reopening but is recorded separately from a gateway receipt', async () => {
  const storage = loadStorage();
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  await storage.rememberSmsHandoff('sms-packet');
  expect(await storage.readSmsHandoffDetails()).toEqual({ packet: 'sms-packet', state: 'opened' });
  await storage.updateSmsHandoff('sms-packet', 'reported-sent');
  jest.resetModules();
  expect(await loadStorage().readSmsHandoffDetails()).toEqual({ packet: 'sms-packet', state: 'reported-sent' });
});

test('an unsent draft is hidden and delayed actions cannot replace a later packet', async () => {
  const storage = loadStorage();
  mockGetToken.mockResolvedValue(tokenFor('reporter-a'));
  await storage.rememberSmsHandoff('old-draft');
  await storage.updateSmsHandoff('old-draft', 'unsent');
  expect(await storage.readSmsHandoffDetails()).toBeNull();
  await storage.rememberSmsHandoff('newer-draft');
  await storage.updateSmsHandoff('old-draft', 'reported-sent');
  expect(await storage.readSmsHandoffDetails()).toEqual({ packet: 'newer-draft', state: 'opened' });
});
