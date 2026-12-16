import { RoleApplicationDraft } from '../../app/services/roleApplicationDraft';
import ApiClient from '../../app/services/api/client';

jest.mock('../../app/services/api/client', () => ({
  __esModule: true, default: { getSessionVersion: jest.fn() },
}));

test('a reopened application restores its own fields, while discarding clears only that role', () => {
  ApiClient.getSessionVersion.mockReturnValue(1);
  RoleApplicationDraft.openField('guardian.formData', '').save('Saved guardian draft');
  RoleApplicationDraft.openField('organization.formData', '').save('Saved organization draft');
  expect(RoleApplicationDraft.has('guardian')).toBe(true);
  expect(RoleApplicationDraft.openField('guardian.formData', '').initial).toBe('Saved guardian draft');
  RoleApplicationDraft.clear('guardian');
  expect(RoleApplicationDraft.has('guardian')).toBe(false);
  expect(RoleApplicationDraft.has('organization')).toBe(true);
});

test('signing into another account clears the old draft and rejects delayed writes', () => {
  ApiClient.getSessionVersion.mockReturnValue(2);
  const previousForm = RoleApplicationDraft.openField('guardian.formData', '');
  previousForm.save('First account');
  ApiClient.getSessionVersion.mockReturnValue(3);
  previousForm.save('Late save from first account');
  expect(RoleApplicationDraft.has('guardian')).toBe(false);
});
