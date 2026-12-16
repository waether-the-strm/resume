// The shape of an invitation key (#291, ADR 0015). Pure, so the Worker (the gate, the store) and
// the browser (the tester's link) read a key the same way. worker/invites.ts re-exports these.

/** No 0 or O, no 1, I or L: a key read aloud or typed from a phone cannot be misread. */
export const KEY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const KEY_LENGTH = 6

/** The key a link carries, upper-cased; "" unless it is exactly KEY_LENGTH characters of KEY_ALPHABET. */
export function readKey(value: unknown): string {
  if (typeof value !== "string") return ""
  const key = value.trim().toUpperCase()
  if (key.length !== KEY_LENGTH) return ""
  for (const char of key) if (!KEY_ALPHABET.includes(char)) return ""
  return key
}
