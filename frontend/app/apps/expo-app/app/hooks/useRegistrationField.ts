import { useEffect, useState } from 'react';
import RegistrationDraft from '../services/registrationDraft';

export function useRegistrationField<T>(key: string, initial: T) {
  const [field] = useState(() => RegistrationDraft.openField(key, initial));
  const [value, setValue] = useState<T>(() => field.initial);

  useEffect(() => {
    field.save(value);
  }, [field, value]);

  return [value, setValue] as const;
}
