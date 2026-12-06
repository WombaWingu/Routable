// Supabase's sign-in errors in plain words: what went wrong and what to do next.
// Anything we don't recognize gets a general line rather than the raw server message.

const MESSAGES = [
  [/invalid login credentials/i, "That email and password don’t match. Check them, or reset your password."],
  [/email not confirmed/i, "Confirm your email first: open the link we sent you, then sign in."],
  [/already registered|already been registered|already exists/i, "There’s already an account with that email. Sign in instead."],
  [/password should be at least|password is too short|weak password/i, "Use a password of at least 6 characters."],
  [/unable to validate email|invalid email|email address .* is invalid/i, "That email address doesn’t look right. Check it and try again."],
  [/rate limit|too many requests|security purposes/i, "Too many tries for now. Wait a minute, then try again."],
  [/link is invalid|has expired|otp_expired/i, "That link has expired. Sign in, or create your account again to get a new one."],
  [/failed to fetch|network|load failed/i, "Couldn’t reach Routable. Check your connection and try again."],
];

export const FALLBACK = "Something went wrong with your account. Try again, or browse walks without one.";

export function friendlyAuthError(error) {
  const text = typeof error === "string" ? error : error?.message ?? "";
  return MESSAGES.find(([pattern]) => pattern.test(text))?.[1] ?? FALLBACK;
}
