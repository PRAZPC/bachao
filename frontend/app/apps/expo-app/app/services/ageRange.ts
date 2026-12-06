// Turns the age range chosen on the profile form ("25 - 34", "65+") into the single age number the
// backend wants: the first number in the text, or 25 when there is none (as "Under 18" does today).
export function ageFromRange(range: string): number {
  return parseInt(String(range).split(/[^0-9]/)[0], 10) || 25;
}
