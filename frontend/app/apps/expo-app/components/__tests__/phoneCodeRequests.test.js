import ApiClient from '../../app/services/api/client';
import { UserService } from '../../app/services/api/user.service';

jest.mock('../../app/services/api/client', () => ({ post: jest.fn() }));

test.each([
  ['request', () => UserService.requestPhoneCode('test-phone')],
  ['sign in', () => UserService.verifyPhone('test-phone', 123456, 'test-challenge')],
  ['register', () => UserService.registerStep1({ phone_number: 'test-phone', otp: 123456, challenge_id: 'test-challenge' })],
])('%s gives the user control of phone code retries', async (_, request) => {
  ApiClient.post.mockRejectedValueOnce(new Error('Network timeout'));
  await expect(request()).rejects.toThrow('Network timeout');
  expect(ApiClient.post).toHaveBeenLastCalledWith(
    expect.any(String), expect.any(Object), { retries: 0, timeoutMs: 10000 },
  );
});
