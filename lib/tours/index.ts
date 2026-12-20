/**
 * Guided tours: lookup helpers. Definitions live in ./definitions.ts; the engine is components/tour.
 */
import type { HelpAudience } from "@/lib/help/types";
import { ALL_TOURS } from "./definitions";
import type { TourDefinition } from "./types";

export type { TourDefinition, TourStep, TourStepType } from "./types";
export { ALL_TOURS } from "./definitions";

export interface TourEligibility {
  audience: HelpAudience | null;
  isInstitutional: boolean;
  isModuleLocked: (moduleKey?: string | null) => boolean;
  /** Restricted school admins: may they open this page? */
  canPath: (path: string) => boolean;
}

export function normalizeTourPath(path: string): string {
  const clean = String(path || "/").split(/[?#]/)[0].replace(/\/+$/, "");
  return clean || "/";
}

export function findTourById(id: string): TourDefinition | null {
  return ALL_TOURS.find((t) => t.id === id) ?? null;
}

/** Can this person use the feature the tour shows? */
export function isTourAllowed(tour: TourDefinition, ctx: TourEligibility): boolean {
  if (!ctx.audience || !tour.audiences.includes(ctx.audience)) return false;
  const moduleKey = ctx.isInstitutional ? tour.module?.inst : tour.module?.ind;
  if (moduleKey && ctx.isModuleLocked(moduleKey)) return false;
  return tour.routes.every((r) => ctx.canPath(r));
}

/** The tour for this page that this person may take (finished or not), or null. */
export function findTourForPath(path: string, ctx: TourEligibility): TourDefinition | null {
  const current = normalizeTourPath(path);
  return (
    ALL_TOURS.find(
      (t) => t.routes.some((r) => normalizeTourPath(r) === current) && isTourAllowed(t, ctx),
    ) ?? null
  );
}
