/**
 * Every StudentSpark account signs in with a one-time code sent by email, so accounts must use a
 * real inbox (Gmail, Yahoo, Outlook, school mail...). Mirrors the mobile/backend rule.
 */
const NON_DELIVERABLE =
  /(\.studentspark\.ng|@studentspark\.ng|\.spark|\.local|\.test|\.invalid|\.example|@example\.com)$/i;

/** Returns an error message, or null when the email is a usable real address. */
export function validateRealEmail(raw: string, label = "Email"): string | null {
  const email = (raw || "").trim().toLowerCase();
  if (!email) {
    return `${label} is required. Use a real email (e.g. name@gmail.com) — sign-in codes are sent there.`;
  }
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
    return `"${email}" is not a valid email address.`;
  }
  if (NON_DELIVERABLE.test(email)) {
    return `"${email}" can't receive emails. Use a real address such as name@gmail.com.`;
  }
  return null;
}

export const REAL_EMAIL_HINT =
  "Sign-in codes are emailed here, so use a real inbox (e.g. Gmail).";
