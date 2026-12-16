import ApiClient from './api/client';

const fields = new Map<string, unknown>();
let version = -1;

function currentDraft() {
  const session = ApiClient.getSessionVersion();
  if (session !== version) {
    version = session;
    fields.clear();
  }
  return { session, fields };
}

export const RoleApplicationDraft = {
  openField<T>(key: string, initial: T) {
    const draft = currentDraft();
    return {
      initial: draft.fields.has(key) ? draft.fields.get(key) as T : initial,
      save(value: T) {
        if (draft.session !== currentDraft().session) return;
        if (Object.is(value, initial)) fields.delete(key);
        else fields.set(key, value);
      },
    };
  },

  has(role: string) {
    return [...currentDraft().fields.keys()].some(key => key.startsWith(role + '.'));
  },

  clear(role: string) {
    for (const key of currentDraft().fields.keys()) {
      if (key.startsWith(role + '.')) fields.delete(key);
    }
  },
};
