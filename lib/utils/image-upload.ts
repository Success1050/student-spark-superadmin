export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_ACCEPT_ATTR = "image/jpeg,image/png,image/webp";

/** Returns a friendly error message, or null when the file is acceptable. */
export function validateImageFile(file: File | null | undefined): string | null {
  if (!file) return "No file selected.";
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Please choose a JPEG, PNG or WEBP image.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `That image is ${mb} MB. The maximum allowed size is 5 MB.`;
  }
  if (file.size === 0) return "That file appears to be empty.";
  return null;
}
