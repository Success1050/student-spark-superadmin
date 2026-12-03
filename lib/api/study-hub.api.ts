import { webApiClient } from "./web-client";

/* -------------------------------------------------------------------------- */
/* My Subjects, Study Partners, Parent focus view                             */
/* -------------------------------------------------------------------------- */

export interface StudySubjectSummary {
  subjectKey: string;
  keys: string[];
  name: string;
  examCode: string | null;
  color: string | null;
  saved: boolean;
  savedId: string | null;
  sources: ("saved" | "exam" | "notes" | "mastery")[];
  readiness: number;
  practised: boolean;
  topicsPractised: number;
  topicsTotal: number | null;
  weakest: { topic: string; score: number; subjectKey: string }[];
  examDate: string | null;
  examDateSource: "saved" | "exam_track" | null;
  daysToExam: number | null;
  weeklyGoalMinutes: number | null;
  focusMinutesThisWeek: number;
  suggestedWeeklyMinutes: number;
  autoSuggestedWeeklyMinutes: number;
  goalSource: "saved" | "auto";
  counts: { notes: number; pastQuestions: number };
  links: {
    notes: { id: string; title: string; href: string }[];
    pastQuestions: { id: string; title: string; year?: string; href: string }[];
    examTrack: { examCode: string; subject: string; href: string } | null;
  };
  lastPracticedAt: string | null;
}

export interface SubjectsResponse {
  success: boolean;
  weekStart: string;
  totalFocusMinutesThisWeek: number;
  subjects: StudySubjectSummary[];
}

export interface SubjectDetailResponse {
  success: boolean;
  subject: StudySubjectSummary;
  notes: { id: string; title: string; courseCode: string; createdAt: string }[];
  pastQuestions: { id: string; title: string; subject: string; year: string; createdAt: string }[];
  topics: { topic: string; subjectKey: string; score: number | null; attempts: number; weight: number | null; lastPracticedAt: string | null }[];
  focusSessions: { id: string; topic: string | null; minutes: number; plannedMinutes: number; status: string; deepFocus: boolean; startedAt: string }[];
  upcomingTasks: { id: string; title: string; topic: string | null; date: string; startTime: string; durationMinutes: number }[];
}

export interface SaveSubjectInput {
  id?: string;
  name: string;
  examDate?: string | null;
  weeklyGoalMinutes?: number | null;
  color?: string | null;
}

export interface PartnerWeek {
  weekStart: string;
  focusMinutes: number;
  focusSessions: number;
  drillsCompleted: number;
  quizzesCompleted: number;
  readinessAvg: number | null;
}

export interface PartnerUser {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface PartnersResponse {
  success: boolean;
  weekStart: string;
  maxPartners: number;
  me: PartnerWeek | null;
  partners: { partnerId: string; since: string; user: PartnerUser; week: PartnerWeek | null }[];
  incoming: { partnerId: string; createdAt: string; user: PartnerUser }[];
  outgoing: { partnerId: string; createdAt: string; user: PartnerUser }[];
}

export type ParentChildFocus =
  | { studentId: string; name: string; avatarUrl: string | null; relationship: string; locked: true; reason: string }
  | {
      studentId: string;
      name: string;
      avatarUrl: string | null;
      relationship: string;
      locked: false;
      focusMinutesTotal: number;
      focusByDay: { date: string; minutes: number }[];
      focusSessions: number;
      drillsCompleted: number;
      quizzesCompleted: number;
      readinessAvg: number | null;
      subjects: { subject: string; examCode: string | null; readiness: number }[];
    };

export interface ParentChildrenFocusResponse {
  success: boolean;
  weekStart: string;
  children: ParentChildFocus[];
}

export const studyHubApi = {
  subjects: () => webApiClient.get<SubjectsResponse>("/learning/subjects"),
  subject: (subjectKey: string) =>
    webApiClient.get<SubjectDetailResponse>(`/learning/subjects/${encodeURIComponent(subjectKey)}`),
  saveSubject: (input: SaveSubjectInput) => webApiClient.post<{ success: boolean }>("/learning/subjects", input),
  deleteSubject: (id: string) => webApiClient.delete<{ success: boolean }>(`/learning/subjects/${encodeURIComponent(id)}`),

  partners: () => webApiClient.get<PartnersResponse>("/learning/partners"),
  invite: (identifier: string) =>
    webApiClient.post<{ success: boolean; message?: string; alreadyInvited?: boolean }>("/learning/partners/invite", { identifier }),
  accept: (id: string) =>
    webApiClient.post<{ success: boolean; message?: string }>(`/learning/partners/${encodeURIComponent(id)}/accept`, {}),
  remove: (id: string) => webApiClient.delete<{ success: boolean }>(`/learning/partners/${encodeURIComponent(id)}`),

  parentChildrenFocus: () => webApiClient.get<ParentChildrenFocusResponse>("/learning/parent/children-focus"),
};

/* ------------------------------- helpers -------------------------------- */

export function formatMinutes(min: number): string {
  const m = Math.max(0, Math.round(min || 0));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function examCountdownText(days: number | null): string | null {
  if (days === null || days === undefined) return null;
  if (days === 0) return "Exam today";
  if (days === 1) return "Exam tomorrow";
  if (days < 14) return `${days} days to exam`;
  return `${Math.round(days / 7)} weeks to exam`;
}

export const readinessTone = (pct: number) =>
  pct >= 70 ? { text: "text-emerald-600", bar: "bg-emerald-500" } : pct >= 40 ? { text: "text-amber-600", bar: "bg-amber-500" } : { text: "text-rose-600", bar: "bg-rose-500" };

/** Web routes for things the API links to. */
export const webLinks = {
  fixIt: (subjectKey: string, topic: string) =>
    `/app/planner?tab=DRILLS&subject=${encodeURIComponent(subjectKey)}&topic=${encodeURIComponent(topic)}`,
  pastPaper: (id: string) => `/app/past-questions?pastQuestionId=${encodeURIComponent(id)}`,
  notes: () => "/app/academics",
  examTrack: () => "/app/exam-tracks",
  subject: (subjectKey: string) => `/app/subjects/${encodeURIComponent(subjectKey)}`,
};

export function weekdayShort(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] || "";
}
