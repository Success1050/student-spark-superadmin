/**
 * Tour memory: finished/skipped tours per user (localStorage) and the running tour (sessionStorage,
 * so it survives page changes and reloads in this tab).
 */

const DONE_KEY = "ss-tours-done:";
const ACTIVE_KEY = "ss-tour-active";

export type TourOutcome = "done" | "skipped";

export interface ActiveTourState {
  tourId: string;
  userId: string;
  stepIndex: number;
  /** Page the tour started on: steps without their own route live here. */
  startPath: string;
  /** How many steps were actually shown (0 = nothing could be shown, so don't remember it). */
  shown: number;
  /** Steps shown so far, in order (for Back). */
  history: number[];
  /** Set when an action step was clicked: lets the steps that need it run. */
  actionDone?: boolean;
  /** Started by the person (help panel), not automatically. */
  manual?: boolean;
}

function readJson<T>(storage: Storage | undefined, key: string): T | null {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function safeLocal(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function safeSession(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function getTourOutcomes(userId: string): Record<string, TourOutcome> {
  return readJson<Record<string, TourOutcome>>(safeLocal(), DONE_KEY + userId) || {};
}

export function hasFinishedTour(userId: string, tourId: string): boolean {
  return Boolean(getTourOutcomes(userId)[tourId]);
}

export function rememberTour(userId: string, tourId: string, outcome: TourOutcome) {
  const all = getTourOutcomes(userId);
  all[tourId] = outcome;
  try {
    safeLocal()?.setItem(DONE_KEY + userId, JSON.stringify(all));
  } catch {
    /* private mode / full */
  }
}

export function loadActiveTour(): ActiveTourState | null {
  return readJson<ActiveTourState>(safeSession(), ACTIVE_KEY);
}

export function saveActiveTour(state: ActiveTourState | null) {
  try {
    if (state) safeSession()?.setItem(ACTIVE_KEY, JSON.stringify(state));
    else safeSession()?.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
}
