import { webApiClient } from "./web-client";

// ───────────── Exam paper generator ─────────────
export type ExamPaperStatus = "DRAFT" | "PENDING_REVIEW" | "CHANGES_REQUESTED" | "APPROVED";
export type ExamPaperDifficulty = "EASY" | "MEDIUM" | "HARD" | "MIXED";
export type ExamPaperMode = "OBJECTIVES" | "THEORY" | "BOTH";

export interface ExamObjectiveQuestion {
  question: string;
  options: string[];
  /** Letter of the right option: A to E ("" when none is picked yet). */
  answer: string;
}

export interface ExamTheoryQuestion {
  question: string;
  marks: number | null;
  guide: string;
}

export interface ExamPaperSections {
  objectives: { title: string; instruction: string; questions: ExamObjectiveQuestion[] };
  theory: { title: string; instruction: string; answerCount: number | null; questions: ExamTheoryQuestion[] };
}

export interface ExamPaperListItem {
  id: string;
  title: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  sessionName: string | null;
  termName: string | null;
  /** True when the paper's term is closed; records are then final. */
  isTermClosed?: boolean;
  termIsClosed?: boolean;
  difficulty: ExamPaperDifficulty | string;
  objectiveCount: number;
  theoryCount: number;
  status: ExamPaperStatus;
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  updatedAt: string;
}

export interface ExamPaperView extends ExamPaperListItem {
  schoolId: string;
  sessionId: string | null;
  termId: string | null;
  durationText: string | null;
  instructions: string | null;
  settings: Record<string, unknown>;
  sections: ExamPaperSections;
  reviewedByName: string | null;
  createdAt: string;
  school?: { name?: string | null; logoUrl?: string | null; address?: string | null; institutionType?: string | null } | null;
}

export interface ExamPaperSessionOption {
  id: string;
  name: string;
  isCurrent: boolean;
  /** True when every term in the session is closed. */
  isClosed?: boolean;
  terms: Array<{ id: string; name: string; isCurrent: boolean; isClosed?: boolean }>;
}

export interface ExamPaperOptions {
  classes: Array<{ id: string; name: string; subjects: Array<{ id: string; name: string; courseCode: string }> }>;
  sessions: ExamPaperSessionOption[];
  /** True when no open term is left to create work in. */
  allTermsClosed?: boolean;
}

export interface GenerateExamPaperBody {
  subjectId: string;
  classId: string;
  sessionId?: string;
  termId?: string;
  title?: string;
  durationText?: string;
  instructions?: string;
  mode: ExamPaperMode;
  difficulty: ExamPaperDifficulty;
  objectiveCount?: number;
  theoryCount?: number;
  totalQuestions?: number;
  objectivePercent?: number;
  optionsPerQuestion?: number;
  theoryAnswerCount?: number;
  includeMarkingGuide?: boolean;
  noteIds?: string[];
  noteText?: string;
  fileBase64?: string;
  fileName?: string;
  mimeType?: string;
}

export interface UpdateExamPaperBody {
  title?: string;
  durationText?: string;
  instructions?: string;
  sessionId?: string | null;
  termId?: string | null;
  sections?: ExamPaperSections;
}

export const teacherPortalApi = {
  dashboard: () => webApiClient.get<any>("/teacher/dashboard"),
  profile: () => webApiClient.get<any>("/teacher/profile"),
  updateProfile: (body: any) => webApiClient.patch<any>("/teacher/profile", body),
  courses: () => webApiClient.get<any[]>("/teacher/courses"),
  classes: () => webApiClient.get<any[]>("/teacher/classes"),
  roster: (params?: { classId?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.classId) q.set("classId", params.classId);
    if (params?.search) q.set("search", params.search);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any[]>(`/teacher/roster${qs}`);
  },
  studentDetail: (studentProfileId: string, termId?: string) =>
    webApiClient.get<any>(
      `/teacher/roster/${encodeURIComponent(studentProfileId)}/record${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  /** Form / class teacher only (403 otherwise). Returns `{ credentialSlip }`. */
  resetStudentPassword: (studentProfileId: string) =>
    webApiClient.post<any>(
      `/teacher/students/${encodeURIComponent(studentProfileId)}/reset-password`,
      {},
    ),

  // Attendance
  attendanceSummary: (
    targetId: string,
    opts?: { byClass?: boolean; date?: string; termId?: string; threshold?: number },
  ) => {
    const byClass = Boolean(opts?.byClass);
    const q = new URLSearchParams();
    if (opts?.date) q.set("date", opts.date);
    if (opts?.termId) q.set("termId", opts.termId);
    if (opts?.threshold !== undefined) q.set("threshold", String(opts.threshold));
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any>(
      byClass
        ? `/attendance/classes/${encodeURIComponent(targetId)}/summary${qs}`
        : `/attendance/subjects/${encodeURIComponent(targetId)}/summary${qs}`,
    );
  },
  dailySessionDetail: (targetId: string, sessionId: string, byClass = false) =>
    webApiClient.get<any>(
      byClass
        ? `/attendance/classes/${encodeURIComponent(targetId)}/sessions/${encodeURIComponent(sessionId)}/detail`
        : `/attendance/subjects/${encodeURIComponent(targetId)}/sessions/${encodeURIComponent(sessionId)}/detail`,
    ),
  termAttendanceReport: (targetId: string, termId?: string, byClass = false) =>
    webApiClient.get<any>(
      `${byClass ? `/attendance/classes/${encodeURIComponent(targetId)}` : `/attendance/subjects/${encodeURIComponent(targetId)}`}/report${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  studentAttendanceDetail: (targetId: string, studentId: string, byClass = false) =>
    webApiClient.get<any>(
      byClass
        ? `/attendance/classes/${encodeURIComponent(targetId)}/students/${encodeURIComponent(studentId)}`
        : `/attendance/subjects/${encodeURIComponent(targetId)}/students/${encodeURIComponent(studentId)}`,
    ),
  updateAttendanceThreshold: (targetId: string, minAttendancePercent: number, byClass = false) =>
    webApiClient.patch<any>(
      byClass
        ? `/attendance/classes/${encodeURIComponent(targetId)}/threshold`
        : `/attendance/subjects/${encodeURIComponent(targetId)}/threshold`,
      { minAttendancePercent },
    ),
  generatePin: (body: { subjectId?: string; classId?: string; durationMinutes?: number; sessionId?: string }) =>
    webApiClient.post<any>("/attendance/sessions/pin", body),
  submitRollCall: (body: {
    subjectId?: string;
    classId?: string;
    sessionId?: string;
    sessionDate?: string;
    startNewSession?: boolean;
    records: Array<{ studentId: string; status: string }>;
  }) => webApiClient.post<any>("/attendance/sessions/roll-call", body),

  // Gradebook
  gradebook: (subjectId: string, termId?: string) =>
    webApiClient.get<any>(
      `/assessments-grading/subjects/${encodeURIComponent(subjectId)}/gradebook${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  saveGrades: (
    subjectId: string,
    body: {
      termId?: string;
      entries: Array<{
        studentId: string;
        scores: Record<string, number | null>;
        teacherComment?: string;
      }>;
    },
  ) => webApiClient.post<any>(`/assessments-grading/subjects/${encodeURIComponent(subjectId)}/grades`, body),
  updateSubjectConfig: (
    subjectId: string,
    body: {
      caMode?: "DIRECT_SUM" | "CA_POOL_SCALED";
      caWeightTotal?: number;
      examWeightTotal?: number;
      components?: Array<{
        key: string;
        label: string;
        maxScore: number;
        role?: "CA" | "EXAM";
        isOptional?: boolean;
      }>;
      gpaScaleMax?: number;
      resetToSchoolDefault?: boolean;
    },
  ) =>
    webApiClient.patch<any>(
      `/assessments-grading/subjects/${encodeURIComponent(subjectId)}/config`,
      body,
    ),
  importCbtScores: (subjectId: string, body: { quizId: string; targetComponentKey: string; termId?: string }) =>
    webApiClient.post<any>(`/assessments-grading/subjects/${encodeURIComponent(subjectId)}/import-cbt`, body),

  // Traits
  classTraits: (classId: string, termId?: string) =>
    webApiClient.get<any>(
      `/assessments-grading/classes/${encodeURIComponent(classId)}/traits${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  saveStudentTraits: (classId: string, studentId: string, body: any) =>
    webApiClient.patch<any>(
      `/assessments-grading/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/traits`,
      body,
    ),

  // CBT
  cbts: (subjectId?: string) =>
    webApiClient.get<any[]>(`/teacher/cbt${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ""}`),
  generateCbt: (body: { subjectId: string; noteId?: string; noteText?: string; fileBase64?: string; fileName?: string; mimeType?: string; questionCount?: number; difficulty?: string; includeExplanations?: boolean }) =>
    webApiClient.post<any>("/teacher/cbt/generate-questions", body, { timeoutMs: 90_000 }),
  createCbt: (body: any) => webApiClient.post<any>("/teacher/cbt", body),
  cbtSubmissions: (quizId: string) =>
    webApiClient.get<any>(`/teacher/cbt/${encodeURIComponent(quizId)}/submissions`),

  // Notes, Schemes of Work & Royalties
  notes: (subjectId?: string) =>
    webApiClient.get<any[]>(`/teacher/notes${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ""}`),
  /** Notes with an optional term/session filter (by date the note was shared). */
  notesWithMeta: (filters: { subjectId?: string; termId?: string; sessionId?: string }) => {
    const q = new URLSearchParams({ withMeta: "1" });
    if (filters.subjectId) q.set("subjectId", filters.subjectId);
    if (filters.termId) q.set("termId", filters.termId);
    if (filters.sessionId) q.set("sessionId", filters.sessionId);
    return webApiClient.get<{ notes: any[]; termFilterApplied: boolean; termFilterIgnored: boolean }>(
      `/teacher/notes?${q.toString()}`,
    );
  },
  generateNoteDraft: (body: {
    subjectId: string;
    topic: string;
    mode?: "FULL_NOTE" | "SUMMARIZE";
    sourceTextOrHints?: string;
  }) =>
    webApiClient.post<any>("/teacher/notes/generate", body, { timeoutMs: 90_000 }),
  createNote: (body: {
    title: string;
    summary?: string;
    courseCode: string;
    subjectId: string;
    classId: string;
    listsOfTopic?: string[];
    fileBase64?: string;
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
    alsoPostToClassHandouts?: boolean;
  }) => webApiClient.post<any>("/teacher/notes", body, { timeoutMs: 60_000 }),
  updateNote: (
    noteId: string,
    body: {
      title?: string;
      summary?: string;
      listsOfTopic?: string[];
      alsoPostToClassHandouts?: boolean;
    },
  ) => webApiClient.patch<any>(`/teacher/notes/${encodeURIComponent(noteId)}`, body),
  deleteNote: (noteId: string) =>
    webApiClient.delete<any>(`/teacher/notes/${encodeURIComponent(noteId)}`),
  listSchemes: (subjectId?: string) =>
    webApiClient.get<any[]>(
      `/teacher/schemes${subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : ""}`,
    ),
  parseScheme: (body: {
    subjectId: string;
    termLabel?: string;
    rawText?: string;
    fileBase64?: string;
    fileName?: string;
    mimeType?: string;
  }) => webApiClient.post<any>("/teacher/schemes/parse", body, { timeoutMs: 90_000 }),
  saveScheme: (body: {
    id?: string;
    subjectId: string;
    termLabel: string;
    title?: string;
    rawText?: string;
    weeks: Array<{
      weekNumber: number;
      weekLabel?: string;
      topic: string;
      subtopics?: string[];
      objectives?: string[];
      noteId?: string | null;
    }>;
  }) => webApiClient.post<any>("/teacher/schemes", body),
  deleteScheme: (schemeId: string) =>
    webApiClient.delete<any>(`/teacher/schemes/${encodeURIComponent(schemeId)}`),
  royalties: () => webApiClient.get<any>("/marketplace/lecturer/royalties"),
  configureNuban: (body: { bankCode: string; accountNumber: string; bankName?: string }) =>
    webApiClient.post<any>("/marketplace/lecturer/nuban", body),
  banks: () => webApiClient.get<any[]>("/finance/banks"),

  // Class Promotion Review (Form / Assigned Class Teachers)
  promotionsOverview: (schoolId?: string) =>
    webApiClient.get<any>(
      `/promotions/overview${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  promotionPreview: (classId: string, schoolId?: string) =>
    webApiClient.get<any>(
      `/promotions/classes/${encodeURIComponent(classId)}/preview${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  confirmPromotionReview: (
    classId: string,
    body: {
      sessionId?: string;
      exceptions?: Array<{
        studentId: string;
        decision: "PROMOTED" | "ON_TRIAL" | "REPEATED" | "GRADUATED";
        note?: string;
      }>;
    },
    schoolId?: string,
  ) =>
    webApiClient.post<any>(
      `/promotions/classes/${encodeURIComponent(classId)}/teacher-confirm${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
      body,
    ),

  // Tertiary Course Rep Delegation & Venue Hub
  courseRepDashboard: () => webApiClient.get<any>("/course-rep/dashboard"),
  courseRepDelegates: (classId?: string) =>
    webApiClient.get<any>(
      `/course-rep/delegates${classId ? `?classId=${encodeURIComponent(classId)}` : ""}`,
    ),
  assignCourseRep: (body: {
    studentId: string;
    classId?: string;
    subjectId?: string;
    title?: string;
    canBroadcastVenue?: boolean;
    canDistributeSlides?: boolean;
    canGenerateAttendanceSlips?: boolean;
  }) => webApiClient.post<any>("/course-rep/assign", body),
  revokeCourseRep: (assignmentId: string) =>
    webApiClient.delete<any>(`/course-rep/assign/${encodeURIComponent(assignmentId)}`),
  courseRepBroadcast: (body: {
    classId: string;
    subjectId?: string;
    title: string;
    message: string;
    venue?: string;
    scheduledTime?: string;
    urgency?: "NORMAL" | "URGENT" | "CANCELLED";
  }) => webApiClient.post<any>("/course-rep/broadcast", body),
  distributeSlide: (body: {
    classId: string;
    subjectId?: string;
    courseCode?: string;
    title: string;
    description?: string;
    fileBase64?: string;
    fileName?: string;
    fileUrl?: string;
    fileSize?: number;
  }) => webApiClient.post<any>("/course-rep/distribute-slide", body),
  createAttendanceSlip: (body: {
    classId: string;
    subjectId?: string;
    courseCode?: string;
    courseTitle?: string;
    venue?: string;
    validMinutes?: number;
  }) => webApiClient.post<any>("/course-rep/attendance-slip", body),

  // AI Exam Paper Generator (approval flow with the school admin)
  examPaperOptions: () => webApiClient.get<ExamPaperOptions>("/teacher/exam-papers/options"),
  examPapers: (filters?: { status?: string; subjectId?: string; classId?: string }) => {
    const q = new URLSearchParams();
    Object.entries(filters || {}).forEach(([k, v]) => {
      if (v) q.set(k, String(v));
    });
    return webApiClient.get<ExamPaperListItem[]>(`/teacher/exam-papers${q.toString() ? `?${q.toString()}` : ""}`);
  },
  /** Writing the questions can take up to 2 minutes. */
  generateExamPaper: (body: GenerateExamPaperBody) =>
    webApiClient.post<ExamPaperView>("/teacher/exam-papers/generate", body, { timeoutMs: 200_000 }),
  examPaper: (id: string) =>
    webApiClient.get<ExamPaperView>(`/teacher/exam-papers/${encodeURIComponent(id)}`),
  updateExamPaper: (id: string, body: UpdateExamPaperBody) =>
    webApiClient.patch<ExamPaperView>(`/teacher/exam-papers/${encodeURIComponent(id)}`, body),
  submitExamPaper: (id: string) =>
    webApiClient.post<ExamPaperView>(`/teacher/exam-papers/${encodeURIComponent(id)}/submit`, {}),
  withdrawExamPaper: (id: string) =>
    webApiClient.post<ExamPaperView>(`/teacher/exam-papers/${encodeURIComponent(id)}/withdraw`, {}),
  duplicateExamPaper: (id: string) =>
    webApiClient.post<ExamPaperView>(`/teacher/exam-papers/${encodeURIComponent(id)}/duplicate`, {}),
  deleteExamPaper: (id: string) =>
    webApiClient.delete<unknown>(`/teacher/exam-papers/${encodeURIComponent(id)}`),

  // Tertiary Departmental Past Question Verification
  verifyDeptPq: (pqId: string) =>
    webApiClient.post<any>(`/past-questions/departmental/${encodeURIComponent(pqId)}/verify`, {}),
};
