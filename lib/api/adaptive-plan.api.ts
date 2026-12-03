import { webApiClient } from "./web-client";

/* -------------------------------------------------------------------------- */
/* Smart plan: rebuild around weak topics, catch-up, "study now"              */
/* -------------------------------------------------------------------------- */

export type SessionStepType = "NOTE" | "QUIZ" | "DRILL" | "EXAM_TOPIC" | "PAST_QUESTION" | "FOCUS";

/** One step of a ready-to-go session (task.linkMeta.steps). */
export interface SessionStep {
  type: SessionStepType;
  label: string;
  minutes: number;
  noteId?: string;
  quizId?: string;
  pastQuestionId?: string;
  examCode?: string;
  subject?: string;
  subjectKey?: string;
  topic?: string;
  mode?: "fix" | "daily";
}

export interface SmartRebuildBody {
  examDate?: string;
  hoursPerDay?: number;
  days?: number;
  subjects?: string[];
}

export interface SmartRebuildResult {
  success: boolean;
  planId: string;
  examDay: string | null;
  daysPlanned: number;
  tasksCreated: number;
  replacedMissed: number;
  hoursPerDay: number;
  firstTasks: { title: string; day: string; time: string; minutes: number; reason: string; steps: string[] }[];
  message: string;
  creditsSpent: number;
}

export interface CatchUpResult {
  success: boolean;
  moved: { id: string; title: string; from: string; to: string; time: string; minutes: number; shortened: boolean; weak: boolean }[];
  merged: { id: string; title: string; into: string; intoDay: string }[];
  dropped: { id: string; title: string; reason: string }[];
  message: string;
  creditsSpent: number;
}

export interface StudyNowAction {
  type: "TASK" | "NOTE" | "QUIZ" | "DRILL" | "EXAM_TOPIC" | "PAST_QUESTION" | "FOCUS";
  route: string;
  params: Record<string, string>;
  webHref: string;
  studyTaskId?: string;
  steps?: SessionStep[];
}

export interface StudyNowSuggestion {
  kind: "OVERDUE_TASK" | "DUE_REVIEW" | "WEAK_TOPIC" | "NEXT_TASK" | "FOCUS";
  title: string;
  reason: string;
  minutes: number;
  action: StudyNowAction;
}

export interface StudyNowResponse {
  success: boolean;
  minutes: number;
  suggestion: StudyNowSuggestion;
  alternatives: StudyNowSuggestion[];
}

export const adaptivePlanApi = {
  smartRebuild: (body: SmartRebuildBody = {}) =>
    webApiClient.post<SmartRebuildResult>("/study-plan-adaptive/smart-rebuild", body),
  catchUp: () => webApiClient.post<CatchUpResult>("/study-plan-adaptive/catch-up", {}),
  studyNow: (minutes: 15 | 30 | 60) =>
    webApiClient.get<StudyNowResponse>(`/study-plan-adaptive/study-now?minutes=${minutes}`),
};

/** Steps saved on a smart task (empty for older tasks). */
export function stepsOf(task: { linkMeta?: Record<string, any> | null } | null | undefined): SessionStep[] {
  const steps = task?.linkMeta?.steps;
  return Array.isArray(steps) ? (steps as SessionStep[]) : [];
}

/**
 * Where a session step opens in the web student app. FOCUS returns null (start the focus timer);
 * a topic DRILL returns a planner drills link (the planner reads ?tab=DRILLS&topic&subject).
 */
export function webHrefForStep(step: SessionStep): string | null {
  const q = (p: Record<string, string | undefined>) =>
    Object.entries(p)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
      .join("&");
  switch (step.type) {
    case "NOTE":
      return step.noteId ? `/app/academics?noteId=${encodeURIComponent(step.noteId)}` : "/app/academics";
    case "QUIZ":
      return "/app/academics?tab=QUIZZES";
    case "DRILL":
      return step.mode !== "daily" && step.topic && step.subjectKey
        ? `/app/planner?${q({ tab: "DRILLS", topic: step.topic, subject: step.subjectKey })}`
        : "/app/planner?tab=DRILLS";
    case "EXAM_TOPIC":
      return "/app/exam-tracks";
    case "PAST_QUESTION":
      return "/app/past-questions";
    default:
      return null;
  }
}
