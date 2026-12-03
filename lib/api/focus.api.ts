import { webApiClient } from "./web-client";

/* -------------------------------------------------------------------------- */
/* Focus timer: tracked study sessions, daily goal, post-session check         */
/* -------------------------------------------------------------------------- */

export type FocusStatus = "RUNNING" | "COMPLETED" | "ABANDONED";

export interface FocusSession {
  id: string;
  subject: string | null;
  subjectKey: string | null;
  topic: string | null;
  studyTaskId: string | null;
  plannedMinutes: number;
  focusedSeconds: number;
  focusedMinutes: number;
  status: FocusStatus;
  deepFocus: boolean;
  startedAt: string;
  endedAt: string | null;
  checkScore: number | null;
  checkTotal: number | null;
  hasCheck: boolean;
  checkSubmitted: boolean;
}

export interface FocusToday {
  date: string;
  minutes: number;
  goalMinutes: number;
  goalPct: number;
  goalMet: boolean;
}

export interface FocusStats {
  success: boolean;
  today: FocusToday;
  dailyGoalMinutes: number;
  week: {
    weekStart: string;
    totalMinutes: number;
    sessions: number;
    completedSessions: number;
    days: { date: string; minutes: number; sessions: number; goalMet: boolean }[];
    bySubject: { subject: string; minutes: number }[];
  };
  streak: number;
  studiedToday: boolean;
  bestSession: { id: string; minutes: number; subject: string | null; date: string } | null;
  running: FocusSession | null;
  subjectSuggestions: string[];
  limits: { minMinutes: number; maxMinutes: number; goalMin: number; goalMax: number };
}

export interface FocusFinishResult {
  success: boolean;
  alreadyFinished: boolean;
  session: FocusSession;
  summary: {
    minutes: number;
    focusedSeconds: number;
    plannedMinutes: number;
    completed: boolean;
    taskCompleted: boolean;
    canCheck: boolean;
    message: string;
  };
  today: FocusToday;
}

export interface FocusCheckQuestion {
  itemId: string;
  type: "MCQ" | "TRUE_FALSE";
  prompt: string;
  options: string[];
  topic: string;
}

export interface FocusCheckResult {
  score: number;
  total: number;
  percentage: number;
  message: string;
  items: {
    itemId: string;
    prompt: string;
    options: string[];
    topic: string;
    chosenIndex: number | null;
    answerIndex: number;
    correct: boolean;
    explanation: string | null;
  }[];
}

export interface FocusCheck {
  success: boolean;
  reused: boolean;
  creditsSpent: number;
  check: {
    sessionId: string;
    subject: string | null;
    topic: string | null;
    total: number;
    submitted: boolean;
    questions: FocusCheckQuestion[];
  };
  result?: FocusCheckResult;
}

export interface StartFocusBody {
  subject?: string;
  topic?: string;
  studyTaskId?: string;
  plannedMinutes: number;
  deepFocus?: boolean;
}

const path = (id: string, rest = "") => `/learning/focus/${encodeURIComponent(id)}${rest}`;

export const focusApi = {
  stats: () => webApiClient.get<FocusStats>("/learning/focus/stats"),
  start: (body: StartFocusBody) => webApiClient.post<{ success: boolean; session: FocusSession }>("/learning/focus/start", body),
  finish: (id: string, focusedSeconds: number) => webApiClient.post<FocusFinishResult>(path(id, "/finish"), { focusedSeconds }),
  cancel: (id: string) => webApiClient.post<{ success: boolean }>(path(id, "/cancel"), {}),
  /** May need one AI call. */
  check: (id: string) => webApiClient.post<FocusCheck>(path(id, "/check"), {}, { timeoutMs: 60_000 }),
  submitCheck: (id: string, answers: (number | null)[]) =>
    webApiClient.post<{ success: boolean; alreadySubmitted: boolean; result: FocusCheckResult }>(path(id, "/check/submit"), { answers }),
  setGoal: (dailyGoalMinutes: number) =>
    webApiClient.patch<{ success: boolean; dailyGoalMinutes: number; today: FocusToday }>("/learning/focus/goal", { dailyGoalMinutes }),
};
