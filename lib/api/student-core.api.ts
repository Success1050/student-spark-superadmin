import { get, set } from "idb-keyval";
import { notifyCreditSync, WEB_API_BASE_URL, webApiClient } from "./web-client";
import { useWebAuthStore } from "@/store/web-auth.store";
import { dispatchHttp403Enforcement } from "./enforcement-events";

/* -------------------------------------------------------------------------- */
/* Notes, Study Pack, Ask Note & Quizzes                                      */
/* -------------------------------------------------------------------------- */

export interface NoteRow {
  id: string;
  title: string;
  summary?: string | null;
  status?: "QUEUED" | "PROCESSING" | "READY" | "FAILED" | string;
  errorMessage?: string | null;
  fileUrl?: string | null;
  mimeType?: string | null;
  courseCode?: string | null;
  createdAt?: string;
  [k: string]: any;
}

export interface StudyPack {
  version: 1;
  generatedAt: string;
  formats: { quick: string; detailed: string; simple: string };
  flashcards: { front: string; back: string; topic: string }[];
  formulaSheet: { name: string; formula: string; meaning: string }[];
  keyTerms: { term: string; definition: string }[];
}

export interface AskNoteMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AskNoteResponse {
  success: boolean;
  answer: string;
  covered: boolean;
  citations: { pageStart: number; pageEnd: number }[];
  sources: string[];
  followUps: string[];
}

export interface NoteQuizRow {
  id: string;
  title: string;
  mode?: string;
  timeLimit?: number;
  time_limit?: number;
  percentage?: number;
  quiz_data?: any;
  createdAt?: string;
  [k: string]: any;
}

export function uploadNoteWithProgress(params: {
  file: File;
  title: string;
  userId: string;
  onProgress?: (pct: number) => void;
}): Promise<{ noteId: string }> {
  return new Promise((resolve, reject) => {
    const token = useWebAuthStore.getState().accessToken;
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${WEB_API_BASE_URL}/api/notes/upload`);
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        params.onProgress?.(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      let body: any = {};
      try {
        body = JSON.parse(xhr.responseText || "{}");
      } catch {
        body = {};
      }
      const data = body?.data ?? body;
      if (xhr.status >= 200 && xhr.status < 300) {
        notifyCreditSync();
        resolve({ noteId: data?.noteId || "" });
        return;
      }
      const msg =
        body?.error?.message ||
        (typeof body?.error === "string" ? body.error : undefined) ||
        body?.message ||
        `Upload failed (${xhr.status})`;
      const code = body?.code || body?.error?.code;
      const limitReached = Boolean(body?.limitReached || body?.error?.limitReached);
      const errMsg = Array.isArray(msg) ? msg.join(", ") : String(msg);
      if (xhr.status === 403) {
        dispatchHttp403Enforcement(code, body, errMsg);
      }
      const err = new Error(errMsg) as Error & {
        status?: number;
        code?: string;
        limitReached?: boolean;
      };
      err.status = xhr.status;
      err.code = code;
      err.limitReached = limitReached;
      reject(err);
    };

    xhr.onerror = () => reject(new Error("Network error during upload."));

    const fd = new FormData();
    fd.append("file", params.file);
    fd.append("title", params.title);
    fd.append("userId", params.userId);
    fd.append("mimeType", params.file.type || "application/pdf");
    xhr.send(fd);
  });
}

export const studentNotesApi = {
  list: (userId: string) =>
    webApiClient.get<NoteRow[]>(`/notes?userId=${encodeURIComponent(userId)}`),
  getDetail: (noteId: string) =>
    webApiClient.get<NoteRow>(`/notes/${encodeURIComponent(noteId)}`),
  getStatus: (noteId: string) =>
    webApiClient.get<any>(`/api/notes/${encodeURIComponent(noteId)}/status`),
  retry: (noteId: string) =>
    webApiClient.post<any>(`/api/notes/${encodeURIComponent(noteId)}/retry`),
  delete: (noteId: string) =>
    webApiClient.delete(`/notes/${encodeURIComponent(noteId)}`),
  getUploadPolicy: () =>
    webApiClient.get<{
      requireSubscriptionForLargeNotes: boolean;
      largeNotePageThreshold: number;
      requireSubscriptionForOcr: boolean;
      isSubscribed: boolean;
      maxUploadMb: number;
      maxPages: number;
    }>("/api/notes/upload-policy"),
  fetchStudyPack: (noteId: string) =>
    webApiClient.get<{ success: boolean; noteId: string; pack: StudyPack | null }>(
      `/note-study/${encodeURIComponent(noteId)}/pack`,
    ),
  createStudyPack: (noteId: string, regenerate = false) =>
    webApiClient.post<{ success: boolean; noteId: string; pack: StudyPack | null }>(
      `/note-study/${encodeURIComponent(noteId)}/pack`,
      { regenerate },
      { timeoutMs: 90_000 },
    ),
  askNote: (noteId: string, question: string, history: AskNoteMessage[]) =>
    webApiClient.post<AskNoteResponse>(
      `/note-study/${encodeURIComponent(noteId)}/ask`,
      { question, history: history.slice(-6) },
      { timeoutMs: 60_000 },
    ),
  askAiTutor: (payload: {
    question: string;
    noteId?: string;
    contextText?: string;
    chatHistory?: AskNoteMessage[];
    mode?: "EXPLAIN_SIMPLE" | "DEEP_DIVE" | "TEST_ME" | "EXAM_TIPS" | "GENERAL";
  }) =>
    webApiClient.post<{ answer: string; suggestedFollowUps?: string[] }>(
      "/api/ai/tutor-chat",
      payload,
      { timeoutMs: 60_000 },
    ),
  extractTutorFile: async (
    file: File,
  ): Promise<{ fileName: string; extractedText: string; charCount: number; preview: string }> => {
    const fd = new FormData();
    fd.append("file", file);
    return webApiClient.post<{
      fileName: string;
      extractedText: string;
      charCount: number;
      preview: string;
    }>("/api/ai/tutor-extract", fd, { timeoutMs: 90_000 });
  },
  listQuizzes: (userId: string) =>
    webApiClient.get<NoteQuizRow[]>(`/quizzes?userId=${encodeURIComponent(userId)}`),
  getQuiz: (quizId: string) =>
    webApiClient.get<NoteQuizRow>(`/quizzes/${encodeURIComponent(quizId)}`),
  generateQuiz: (noteId: string, mixed = true) =>
    webApiClient.post<{ message: string; quiz: NoteQuizRow }>(
      "/note-study/quizzes/generate",
      { noteId, mixed },
      { timeoutMs: 90_000 },
    ),
  retryMistakes: (quizId: string) =>
    webApiClient.post<{ success: boolean; quiz: NoteQuizRow }>(
      `/note-study/quizzes/${encodeURIComponent(quizId)}/retry`,
      {},
    ),
  startTimedExam: (quizId: string, timeLimitSeconds?: number) =>
    webApiClient.post<{ success: boolean; quiz: NoteQuizRow; timeLimit: number }>(
      `/note-study/quizzes/${encodeURIComponent(quizId)}/timed`,
      timeLimitSeconds ? { timeLimitSeconds } : {},
    ),
  submitQuizScore: (
    quizId: string,
    body: {
      percentage: number;
      totalMarks: number;
      totalPossibleMarks: number;
      correctCount: number;
      answers: (string | null)[];
      timeSpentSeconds?: number;
    },
  ) =>
    webApiClient.patch<any>(`/quizzes/${encodeURIComponent(quizId)}/score`, body),
  scoreHistory: (courseCode?: string) =>
    webApiClient.get<{
      success: boolean;
      average: number | null;
      points: Array<{
        quizId: string;
        title: string;
        courseCode: string;
        percentage: number;
        mode: string;
        date: string;
      }>;
    }>(`/note-study/history${courseCode ? `?courseCode=${encodeURIComponent(courseCode)}` : ""}`),
};

/* -------------------------------------------------------------------------- */
/* Exam Tracks, Mock CBTs, Drills & Weekly Reports                            */
/* -------------------------------------------------------------------------- */

export type ExamCode = "JAMB" | "WAEC" | "NECO" | "POST_UTME" | "UNIVERSITY";

export const examTracksApi = {
  catalog: () =>
    webApiClient.get<{ success: boolean; exams: any[] }>("/exam-tracks/catalog"),
  mine: () =>
    webApiClient.get<{ success: boolean; tracks: any[]; dueReviewCount: number }>(
      "/exam-tracks/mine",
    ),
  enroll: (body: {
    examCode: ExamCode;
    subjects?: string[];
    targetDate?: string | null;
    targetScore?: number | null;
    targetInstitution?: string | null;
  }) => webApiClient.post<any>("/exam-tracks/enroll", body),
  /** University course, or (any other exam) a subject that isn't in the built-in list. */
  addCourse: (course: string, examCode: ExamCode | string = "UNIVERSITY") =>
    webApiClient.post<any>(
      "/exam-tracks/courses",
      { examCode, course },
      { timeoutMs: 60_000 },
    ),
  removeSubject: (examCode: ExamCode, subject: string) =>
    webApiClient.post<any>("/exam-tracks/remove-subject", { examCode, subject }),
  leave: (examCode: ExamCode) =>
    webApiClient.delete(`/exam-tracks/${encodeURIComponent(examCode)}`),
  topics: (examCode: string, subject: string) =>
    webApiClient.get<any>(
      `/exam-tracks/topics?examCode=${encodeURIComponent(examCode)}&subject=${encodeURIComponent(subject)}`,
    ),
  lesson: (examCode: string, subject: string, topic: string) =>
    webApiClient.get<any>(
      `/exam-tracks/lesson?examCode=${encodeURIComponent(examCode)}&subject=${encodeURIComponent(subject)}&topic=${encodeURIComponent(topic)}`,
    ),
  startPractice: (body: {
    examCode: string;
    subject: string;
    topic: string;
    difficulty?: "EASY" | "MEDIUM" | "HARD";
  }) =>
    webApiClient.post<any>("/exam-tracks/practice/start", body, {
      timeoutMs: 90_000,
    }),
  checkPractice: (body: { sessionToken: string; index: number; answerIndex: number }) =>
    webApiClient.post<any>("/exam-tracks/practice/check", body),
  submitPractice: (body: {
    sessionToken: string;
    answers: (number | null)[];
    timeSpentSeconds: number;
  }) =>
    webApiClient.post<any>("/exam-tracks/practice/submit", body, {
      timeoutMs: 45_000,
    }),
  startMock: (body: {
    examCode: string;
    subjects?: string[];
    questionsPerSubject?: number;
    minutes?: number;
  }) =>
    webApiClient.post<any>("/exam-tracks/mock/start", body, {
      timeoutMs: 150_000,
    }),
  submitMock: (body: {
    sessionToken: string;
    answers: (number | null)[];
    flagged: number[];
    timeSpentSeconds: number;
  }) =>
    webApiClient.post<any>("/exam-tracks/mock/submit", body, {
      timeoutMs: 60_000,
    }),
  history: (examCode?: string) =>
    webApiClient.get<{ success: boolean; items: any[] }>(
      `/exam-tracks/history${examCode ? `?examCode=${encodeURIComponent(examCode)}` : ""}`,
    ),
};

export const drillsApi = {
  readiness: () => webApiClient.get<any>("/learning/readiness"),
  progress: () => webApiClient.get<any>("/learning/progress"),
  today: () => webApiClient.get<any>("/learning/drills/today"),
  startToday: () =>
    webApiClient.post<any>("/learning/drills/today/start", {}, { timeoutMs: 60_000 }),
  startFix: (subjectKey: string, topic: string) =>
    webApiClient.post<any>(
      "/learning/drills/fix",
      { subjectKey, topic },
      { timeoutMs: 60_000 },
    ),
  getSession: (sessionId: string) =>
    webApiClient.get<any>(`/learning/drills/${encodeURIComponent(sessionId)}`),
  answer: (
    sessionId: string,
    body: { itemId: string; correct: boolean; quality?: number },
  ) =>
    webApiClient.post<any>(
      `/learning/drills/${encodeURIComponent(sessionId)}/answer`,
      body,
    ),
  weeklyReport: (week?: string | null) =>
    webApiClient.get<any>(
      `/learning/reports/weekly${week ? `?week=${encodeURIComponent(week)}` : ""}`,
    ),
  saveParentEmail: (email: string | null) =>
    webApiClient.post<any>("/learning/reports/parent-email", { email }),
};

/* -------------------------------------------------------------------------- */
/* Study Planner & Courses                                                    */
/* -------------------------------------------------------------------------- */

export const plannerApi = {
  adaptiveOverview: () =>
    webApiClient.get<any>("/study-plan-adaptive/overview"),
  rescheduleMissed: () =>
    webApiClient.post<any>("/study-plan-adaptive/reschedule", {}),
  completeTask: (taskId: string, completed: boolean) =>
    webApiClient.patch<any>(
      `/study-plan-adaptive/tasks/${encodeURIComponent(taskId)}/complete`,
      { completed },
    ),
  getPlans: (userId: string) =>
    webApiClient.get<any[]>(`/study-plans?userId=${encodeURIComponent(userId)}`),
  toggleTasks: (planId: string, userId: string, completedTaskIds: string[]) =>
    webApiClient.patch<any>(
      `/study-plans/${encodeURIComponent(planId)}/tasks`,
      { userId, completedTaskIds },
    ),
  generatePlan: (body: {
    userId: string;
    planName?: string;
    examDate?: string;
    duration: number | string;
    hours?: number;
    studyHours?: string;
    subjects?: string[];
    noteIds?: string[];
    aiOptions?: {
      includeRevision?: boolean;
      avoidWeekends?: boolean;
      includeBreaks?: boolean;
    };
  }) => webApiClient.post<any>("/api/study-plan", body, { timeoutMs: 90_000 }),
  getCourses: (userId: string) =>
    webApiClient.get<any[]>(`/users/${encodeURIComponent(userId)}/courses`),
  addCourse: (userId: string, courseCode: string, color: string) =>
    webApiClient.post<any[]>(`/users/${encodeURIComponent(userId)}/courses`, {
      courseCode,
      color,
    }),
  deleteCourse: (userId: string, courseId: string) =>
    webApiClient.delete(`/users/${encodeURIComponent(userId)}/courses/${encodeURIComponent(courseId)}`),
};

/* -------------------------------------------------------------------------- */
/* PQ Predictor, Scanner & 10-Yr Departmental PQs + IndexedDB Offline Cache   */
/* -------------------------------------------------------------------------- */

const OFFLINE_DEPT_PQ_KEY = (uid?: string) =>
  `studentspark_offline_dept_pqs_${uid || "default"}`;

export const pastQuestionsApi = {
  listPapers: () =>
    webApiClient.get<{ success: boolean; papers: any[] }>("/pq-study/papers"),
  getPaper: (id: string) =>
    webApiClient.get<{ success: boolean; paper: any }>(
      `/pq-study/${encodeURIComponent(id)}`,
    ),
  frequency: (subject?: string) =>
    webApiClient.get<any>(
      `/pq-study/frequency${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`,
    ),
  scanPaper: (body: {
    images: string[];
    title?: string;
    subject?: string;
    year?: string;
  }) =>
    webApiClient.post<{ success: boolean; paper: any }>("/pq-study/scan", body, {
      timeoutMs: 180_000,
    }),
  /**
   * Find a past paper online. Cached papers return instantly; otherwise the search is queued
   * in the background and the user is notified (in-app + push) when it finishes.
   */
  findPaperOnline: (body: {
    examBody: string;
    subject: string;
    year: string;
    paperType?: string;
    courseOrSchool?: string;
  }) =>
    webApiClient.post<
      | {
          success: true;
          found: true;
          fromCache: boolean;
          partial?: boolean;
          message?: string;
          sources?: { url: string; title: string }[];
          paper: { id: string; [key: string]: unknown };
        }
      | {
          /** Search queued server-side (~15-60 s); a placeholder paper (processing) is in "My Papers". */
          success: true;
          queued: true;
          found: null;
          paperId: string;
          message: string;
        }
      | { success: false; found: false; message: string }
    >("/pq-study/find", body, { timeoutMs: 45_000 }),
  getModelAnswer: (paperId: string, questionKey: string) =>
    webApiClient.get<any>(
      `/pq-study/${encodeURIComponent(paperId)}/answers/${encodeURIComponent(questionKey)}`,
    ),
  generateModelAnswer: (paperId: string, questionKey: string) =>
    webApiClient.post<any>(
      `/pq-study/${encodeURIComponent(paperId)}/answers/${encodeURIComponent(questionKey)}`,
      {},
      { timeoutMs: 90_000 },
    ),
  selfMark: (paperId: string, questionKey: string, correct: boolean) =>
    webApiClient.post<any>(
      `/pq-study/${encodeURIComponent(paperId)}/self-mark`,
      { questionKey, correct },
    ),
  listPracticeSets: (userId: string) =>
    webApiClient.get<any[]>(
      `/past-questions/practice-sets?userId=${encodeURIComponent(userId)}`,
    ),
  listDepartmental: (filters?: {
    schoolScope?: "MY_SCHOOL" | "ALL_UNIVERSITIES";
    courseCode?: string;
    levelCode?: string;
    academicYear?: string;
    semester?: string;
    search?: string;
  }) => {
    const sp = new URLSearchParams();
    if (filters?.schoolScope) sp.append("schoolScope", filters.schoolScope);
    if (filters?.courseCode?.trim()) sp.append("courseCode", filters.courseCode.trim());
    if (filters?.levelCode?.trim()) sp.append("levelCode", filters.levelCode.trim());
    if (filters?.academicYear?.trim()) sp.append("academicYear", filters.academicYear.trim());
    if (filters?.semester?.trim()) sp.append("semester", filters.semester.trim());
    if (filters?.search?.trim()) sp.append("search", filters.search.trim());
    const qs = sp.toString();
    return webApiClient.get<{
      items: any[];
      yearsAvailable?: string[];
      coursesAvailable?: string[];
    }>(`/past-questions/departmental${qs ? `?${qs}` : ""}`);
  },
  uploadDepartmental: (payload: {
    courseCode: string;
    courseTitle: string;
    departmentName?: string;
    levelCode?: string;
    academicYear: string;
    semester?: string;
    examType?: string;
    questionText?: string;
    fileBase64?: string;
    fileName?: string;
    isSharedPublicly?: boolean;
  }) => webApiClient.post<any>("/past-questions/departmental", payload),
  solveDepartmental: (pqId: string, forceRegenerate = false) =>
    webApiClient.post<any>(
      `/past-questions/departmental/${encodeURIComponent(pqId)}/solve`,
      { forceRegenerate },
      { timeoutMs: 90_000 },
    ),
  syncOfflineBundle: async (userId?: string, courseCode?: string) => {
    const qs = courseCode ? `?courseCode=${encodeURIComponent(courseCode)}` : "";
    const res = await webApiClient.get<{
      syncedAt: string;
      totalQuestions?: number;
      bundle?: any[];
      items?: any[];
    }>(`/past-questions/departmental/offline-bundle${qs}`);
    const items = res.bundle || res.items || [];
    const payload = { syncedAt: res.syncedAt || new Date().toISOString(), items };
    await set(OFFLINE_DEPT_PQ_KEY(userId), payload);
    return payload;
  },
  getOfflineBundle: async (userId?: string) => {
    const cached = await get<{ syncedAt: string | null; items: any[] }>(
      OFFLINE_DEPT_PQ_KEY(userId),
    );
    return cached || { syncedAt: null, items: [] };
  },
};
