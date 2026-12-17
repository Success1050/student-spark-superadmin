/**
 * Accounts created without an email (most students, many teachers) get a placeholder address
 * on the server ending in this domain. It is never a real inbox and must never be shown.
 */
export const INTERNAL_EMAIL_DOMAIN = "@no-email.studentspark.internal";

export function isInternalEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(INTERNAL_EMAIL_DOMAIN));
}

/** Real email, or "" when missing / internal placeholder. Use to prefill edit forms. */
export function realEmail(email?: string | null): string {
  const clean = (email || "").trim();
  return clean && !isInternalEmail(clean) ? clean : "";
}

/** Text to render for an email field: the real address or "No email". */
export function displayEmail(email?: string | null, fallback = "No email"): string {
  return realEmail(email) || fallback;
}
