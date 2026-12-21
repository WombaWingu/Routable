// What a person reads when something fails: our own sentences pass through, machine text (a stack, a status code, a
// vendor's name, "Failed to fetch") becomes the screen's own fallback, and being offline is said as offline.

const MACHINE = /supabase|postgres|jwt|fetch|typeerror|referenceerror|undefined|null|\bstatus\b|\b[45]\d\d\b|[{}<>]|_[a-z]|rls|policy|anon/i;

export function friendlyError(error, fallback, online = globalThis.navigator?.onLine ?? true) {
  if (!online) return "You’re offline. Try again when you’re back.";
  const text = String(error?.message ?? "").trim();
  if (!text || text.length > 160 || MACHINE.test(text)) return fallback;
  return text;
}
