/**
 * Opens an attached document in a new tab with the right file type.
 * PDFs are stored without a ".pdf" ending (a Cloudinary restriction), so opening the
 * link directly downloads a nameless file. Fetching it and re-typing it fixes that.
 */
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
};

export async function openAttachment(url: string, name?: string | null) {
  const ext = (String(name || "").split(".").pop() || "").toLowerCase();
  const urlHasExt = /\.[a-z0-9]{2,5}(\?|$)/i.test(url.split("/").pop() || "");
  // Word / Excel / PowerPoint keep their ending, so the browser handles them normally.
  if (urlHasExt && ext !== "pdf") {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  // Open the tab now (before awaiting) so pop-up blockers allow it.
  const tab = window.open("", "_blank");
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const buf = await res.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 4));
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
    const type = isPdf ? "application/pdf" : MIME_BY_EXT[ext] || "application/octet-stream";
    const blobUrl = URL.createObjectURL(new Blob([buf], { type }));
    if (tab) tab.location.href = blobUrl;
    else window.open(blobUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5 * 60 * 1000);
  } catch {
    if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener,noreferrer");
  }
}
