// Cleans what the person types or pastes into the phone field.
// Keeps digits only; a pasted +977 / 00977 country code is dropped; at most 10 digits remain.
export function cleanPhoneInput(text: string): string {
  let digits = text.replace(/\D/g, '');
  if (digits.length >= 15 && digits.startsWith('00977')) digits = digits.slice(2);
  if (digits.length >= 13 && digits.startsWith('977')) digits = digits.slice(3);
  return digits.slice(0, 10);
}
