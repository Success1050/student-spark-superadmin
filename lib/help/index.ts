/**
 * Feature guides: lookup helpers shared by web and mobile (keep this folder identical in both repos).
 */
import type { HelpAudience, HelpGuide } from "./types";
import { STUDENT_GUIDES } from "./guides-student";
import { TEACHER_GUIDES } from "./guides-teacher";
import { ADMIN_GUIDES } from "./guides-admin";
import { FINANCE_GUIDES } from "./guides-finance";
import { PARENT_GUIDES } from "./guides-parent";

export type { HelpAudience, HelpGuide } from "./types";

export const ALL_GUIDES: HelpGuide[] = [
  ...STUDENT_GUIDES,
  ...TEACHER_GUIDES,
  ...ADMIN_GUIDES,
  ...FINANCE_GUIDES,
  ...PARENT_GUIDES,
];

/** Which guides a signed-in user should see. */
export function helpAudienceFor(role?: string | null, schoolId?: string | null): HelpAudience | null {
  switch (String(role || "").toUpperCase()) {
    case "STUDENT":
      return schoolId ? "school_student" : "independent";
    case "TEACHER":
    case "LECTURER":
      return "teacher";
    case "SCHOOL_ADMIN":
      return "school_admin";
    case "SCHOOL_FINANCE":
    case "BURSAR":
      return "finance";
    case "PARENT":
      return "parent";
    default:
      return null;
  }
}

export function guidesFor(audience: HelpAudience | null): HelpGuide[] {
  if (!audience) return [];
  return ALL_GUIDES.filter((g) => g.audiences.includes(audience));
}

function normalizePath(path: string): string {
  const clean = String(path || "/").split(/[?#]/)[0].replace(/\/+$/, "");
  return clean || "/";
}

/** Portal home pages: their guide is for the home screen only, not every page under it. */
const EXACT_ONLY = new Set(["/", "/app", "/teacher", "/school-admin", "/school-finance", "/parent", "/schoolAdmin", "/schoolFinance"]);

function matches(path: string, prefix: string): boolean {
  const p = normalizePath(prefix);
  if (EXACT_ONLY.has(p)) return path === p;
  return path === p || path.startsWith(`${p}/`);
}

/** The guide for the current screen (longest matching path wins), or null. */
export function findGuideForPath(
  path: string,
  audience: HelpAudience | null,
  platform: "web" | "app",
): HelpGuide | null {
  const current = normalizePath(path);
  let best: { guide: HelpGuide; len: number } | null = null;
  for (const guide of guidesFor(audience)) {
    for (const prefix of guide[platform]) {
      if (matches(current, prefix)) {
        const len = normalizePath(prefix).length;
        if (!best || len > best.len) best = { guide, len };
      }
    }
  }
  return best?.guide ?? null;
}

export function findGuideById(id: string): HelpGuide | null {
  return ALL_GUIDES.find((g) => g.id === id) ?? null;
}

/** Simple search over title, text and keywords. */
export function searchGuides(guides: HelpGuide[], query: string): HelpGuide[] {
  const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return guides;
  return guides.filter((g) => {
    const hay = [g.title, g.area, g.what, g.why, ...g.steps, ...(g.notes || []), ...(g.keywords || [])]
      .join(" ")
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Help Center groups, in the order they first appear. */
export function groupByArea(guides: HelpGuide[]): Array<{ area: string; guides: HelpGuide[] }> {
  const map = new Map<string, HelpGuide[]>();
  for (const g of guides) {
    if (!map.has(g.area)) map.set(g.area, []);
    map.get(g.area)!.push(g);
  }
  return Array.from(map, ([area, list]) => ({ area, guides: list }));
}
