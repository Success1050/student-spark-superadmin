const KEY = "studentspark_device_id_v1";

/**
 * A random id kept in this browser (not cleared on sign-out). After a correct email code the
 * server remembers this browser, so the code isn't asked again here.
 */
export function getWebDeviceId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const existing = window.localStorage.getItem(KEY);
    if (existing && existing.length >= 16) return existing;
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const id = `web-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    window.localStorage.setItem(KEY, id);
    return id;
  } catch {
    return undefined;
  }
}
