/**
 * Guided feature tours ("coach marks"): a dimmed page with a spotlight on one real element at a time.
 * Targets are existing elements marked with data-tour="<key>".
 */
import type { HelpAudience } from "@/lib/help/types";

export type TourStepType = "info" | "action";

export interface TourStep {
  /** Matches an element's data-tour attribute. */
  target: string;
  title: string;
  body: string;
  /** info = Next button. action = waits for the person to click the target (the click does the real thing). */
  type?: TourStepType;
  /** Page this step lives on. Default: the page the tour started on. */
  route?: string;
  /**
   * The target only exists after the previous action step (e.g. inside the form it opens).
   * Skipping that action, or closing what it opened, skips these steps too.
   */
  needsPrevAction?: boolean;
  /** Let the person type/click inside the highlighted element on an info step. Default false. */
  interactive?: boolean;
  /** How long to wait for the target to appear (ms). Default 2500; 6000 for the first step and after an action or page change. */
  waitMs?: number;
}

export interface TourDefinition {
  /** Unique, kebab-case. Stored per user once finished or skipped. */
  id: string;
  title: string;
  /** Who gets this tour (same audiences as the help guides). */
  audiences: HelpAudience[];
  /** Pages where this tour auto-starts on the first visit (exact path match). */
  routes: string[];
  /** Plan module that must be unlocked: school users use `inst`, independent users use `ind`. */
  module?: { inst?: string; ind?: string };
  steps: TourStep[];
  /** Start this tour when this one is finished (not when skipped). */
  next?: string;
}
