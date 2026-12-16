import { useEffect, useState } from 'react';
import RegistrationDraft from '../services/registrationDraft';
import { RoleApplicationDraft } from '../services/roleApplicationDraft';

export function useRegistrationField<T>(key: string, initial: T, fromProfile = false) {
  const [field] = useState(() => (fromProfile ? RoleApplicationDraft : RegistrationDraft).openField(key, initial));
  const [value, setValue] = useState<T>(() => field.initial);

  useEffect(() => {
    field.save(value);
  }, [field, value]);

  return [value, setValue] as const;
}
