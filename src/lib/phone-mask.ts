/** The phone as the person types it: (11) 98765-4321 with 11 digits, (11) 8765-4321 with 10. Only display; the server normalizes. */
export function maskPhone(value: string): string {
  const all = value.replace(/\D/g, "");
  // A number from the phone book may come with the country code (+55): the field is for the local number.
  const digits = (all.length > 11 && all.startsWith("55") ? all.slice(2) : all).slice(0, 11);
  if (!digits) return "";
  if (digits.length < 3) return `(${digits}`;
  const area = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) return `(${area}) ${rest}`;
  return rest.length <= 8 ? `(${area}) ${rest.slice(0, 4)}-${rest.slice(4)}` : `(${area}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

export const phoneDigits = (value: string) => value.replace(/\D/g, "").length;
