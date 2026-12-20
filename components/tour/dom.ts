/** DOM helpers for the guided tour engine. */

export const TOUR_ROOT_ATTR = "data-tour-root";

function isVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) return false;
  if (el.getClientRects().length === 0) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity || "1") > 0.05;
}

/** First visible element marked data-tour="<key>" (hidden ones, e.g. on small screens, don't count). */
export function findTourTarget(key: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(key)}"]`);
  for (const el of Array.from(all)) {
    if (isVisible(el)) return el;
  }
  return null;
}

/**
 * Open modals, drawers and full-screen pages: top-level full-screen overlays that are not the tour itself
 * and do not hold the given target (a form the tour opened is fine).
 */
export function findBlockingOverlay(target?: Element | null): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const overlays = document.querySelectorAll<HTMLElement>(".fixed.inset-0");
  for (const el of Array.from(overlays)) {
    if (el.closest(`[${TOUR_ROOT_ATTR}]`)) continue;
    // Only the outermost overlay of each modal (its backdrop child is part of it).
    const parentOverlay = el.parentElement?.closest(".fixed.inset-0");
    if (parentOverlay) continue;
    if (target && el.contains(target)) continue;
    if (!isVisible(el)) continue;
    return el;
  }
  return null;
}

export function isRectInView(r: DOMRect, margin = 16): boolean {
  return r.top >= margin && r.bottom <= window.innerHeight - margin && r.left >= 0 && r.right <= window.innerWidth;
}
