import { webApiClient } from "./web-client";

export interface BulkImportJobSummary {
  id: string;
  schoolId: string;
  actorId: string;
  kind: "STUDENTS" | "STAFF";
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED";
  totalRows: number;
  processedRows: number;
  createdCount: number;
  failedCount: number;
  retryableCount: number;
  hasSlips: boolean;
  slipsCount: number;
  parentJobId?: string | null;
  errorMessage?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt: string;
}

export interface BulkImportFailedRow {
  /** Spreadsheet row number (the row's `sourceRow`), used as the key when retrying. */
  row: number;
  label: string;
  identifier?: string;
  error: string;
  retryable: boolean;
  /** The full row as submitted (incl. `sourceRow`); null for legacy jobs. */
  data?: Record<string, unknown> | null;
  /** Alias of `data`. */
  rowData?: Record<string, unknown> | null;
}

export interface ImportPreviewUnknown {
  name: string;
  count: number;
  suggestions: Array<{ id: string; name: string }>;
}

/** Raw name as typed in the sheet -> existing id, or "CREATE" to create it. */
export type ImportNameMappings = Record<string, string>;
import type { ExamPaperListItem, ExamPaperView, UpdateExamPaperBody } from "./teacher-portal.api";

export interface SchoolSeatBucket {
  used: number;
  limit: number | null;
  left: number | null;
}

export interface SchoolSeatUsage {
  success?: boolean;
  planName: string | null;
  enforced: boolean;
  students: SchoolSeatBucket;
  staff: SchoolSeatBucket;
}

export interface TermSnapshotFeeCategory {
  key: string;
  title: string;
  structuresCount: number;
  expectedKobo: number;
  collectedKobo: number;
  outstandingKobo: number;
  collectionRatePercent: number;
  invoicesCount: number;
  paidCount: number;
  partPaidCount: number;
  unpaidCount: number;
}

export interface TermSnapshotIntakeStudent {
  userId: string;
  studentProfileId: string | null;
  fullName: string;
  avatarUrl: string | null;
  loginId: string | null;
  matricOrAdmissionNo: string | null;
  classId: string | null;
  className: string | null;
  joinedAt: string;
}

export interface TermSnapshotIntakeTeacher {
  userId: string;
  teacherProfileId: string | null;
  fullName: string;
  avatarUrl: string | null;
  loginId: string | null;
  staffId: string | null;
  joinedAt: string;
}

export interface TermSnapshot {
  scope: {
    mode: "TERM" | "SESSION";
    session: { id: string; name: string };
    term: { id: string; name: string } | null;
    periodStart: string;
    periodEnd: string;
  };
  sessions: Array<{
    id: string;
    name: string;
    isCurrent: boolean;
    terms: Array<{ id: string; name: string; isCurrent: boolean; startDate: string | null; endDate: string | null }>;
  }>;
  fees: {
    totalExpectedKobo: number;
    totalCollectedKobo: number;
    totalOutstandingKobo: number;
    collectionRatePercent: number;
    structuresCount: number;
    invoicesCount: number;
    paidCount: number;
    partPaidCount: number;
    unpaidCount: number;
    categories: TermSnapshotFeeCategory[];
  } | null;
  intake: {
    newStudents: number;
    newTeachers: number;
    total: number;
    byClass: Array<{ classId: string | null; className: string; count: number; isTop: boolean }>;
    topClass: { classId: string | null; className: string; count: number } | null;
    students?: TermSnapshotIntakeStudent[] | null;
    teachers?: TermSnapshotIntakeTeacher[] | null;
  } | null;
  hidden: { fees?: "NO_PERMISSION"; intake?: "NO_PERMISSION" };
}

export const schoolAdminPortalApi = {
  dashboard: (schoolId: string) =>
    webApiClient.get<any>(`/schools/${encodeURIComponent(schoolId)}/dashboard`),

  seatUsage: (schoolId: string) =>
    webApiClient.get<SchoolSeatUsage>(`/schools/${encodeURIComponent(schoolId)}/seats`),

  terminology: (schoolId: string) =>
    webApiClient.get<any>(`/schools/${encodeURIComponent(schoolId)}/terminology`),

  hierarchy: (schoolId: string) =>
    webApiClient.getRaw<any>(`/schools/${encodeURIComponent(schoolId)}/hierarchy`),

  createUnit: (schoolId: string, body: { name: string; code: string; unitType?: string; description?: string }) =>
    webApiClient.post(`/schools/${encodeURIComponent(schoolId)}/hierarchy/academic-unit`, body),
  updateUnit: (schoolId: string, unitId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/hierarchy/academic-unit/${encodeURIComponent(unitId)}`, body),
  deleteUnit: (schoolId: string, unitId: string) =>
    webApiClient.delete(`/schools/${encodeURIComponent(schoolId)}/hierarchy/academic-unit/${encodeURIComponent(unitId)}`),

  createDepartment: (schoolId: string, body: { name: string; code: string; unitId?: string }) =>
    webApiClient.post(`/schools/${encodeURIComponent(schoolId)}/hierarchy/department`, body),
  updateDepartment: (schoolId: string, deptId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/hierarchy/department/${encodeURIComponent(deptId)}`, body),
  deleteDepartment: (schoolId: string, deptId: string) =>
    webApiClient.delete(`/schools/${encodeURIComponent(schoolId)}/hierarchy/department/${encodeURIComponent(deptId)}`),

  createClass: (schoolId: string, body: { name: string; levelCode?: string; departmentId?: string; termOrSemester?: string }) =>
    webApiClient.post(`/schools/${encodeURIComponent(schoolId)}/hierarchy/class`, body),
  updateClass: (schoolId: string, classId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/hierarchy/class/${encodeURIComponent(classId)}`, body),
  deleteClass: (schoolId: string, classId: string) =>
    webApiClient.delete(`/schools/${encodeURIComponent(schoolId)}/hierarchy/class/${encodeURIComponent(classId)}`),
  classDetails: (schoolId: string, classId: string) =>
    webApiClient.getRaw<any>(`/schools/${encodeURIComponent(schoolId)}/hierarchy/class/${encodeURIComponent(classId)}/details`),

  createSubject: (schoolId: string, body: { name: string; courseCode: string; classId: string; departmentId?: string; creditUnits?: number; minAttendancePercent?: number }) =>
    webApiClient.post(`/schools/${encodeURIComponent(schoolId)}/hierarchy/subject`, body),
  updateSubject: (schoolId: string, subjectId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/hierarchy/subject/${encodeURIComponent(subjectId)}`, body),
  deleteSubject: (schoolId: string, subjectId: string) =>
    webApiClient.delete(`/schools/${encodeURIComponent(schoolId)}/hierarchy/subject/${encodeURIComponent(subjectId)}`),

  students: (schoolId: string, params?: { search?: string; classId?: string; departmentId?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.classId) q.set("classId", params.classId);
    if (params?.departmentId) q.set("departmentId", params.departmentId);
    q.set("limit", String(params?.limit ?? 60));
    if (params?.offset) q.set("offset", String(params.offset));
    return webApiClient.getRaw<any>(`/schools/${encodeURIComponent(schoolId)}/students?${q.toString()}`);
  },
  createStudent: (schoolId: string, body: any) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/students`, body),
  updateStudent: (schoolId: string, studentProfileId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/students/${encodeURIComponent(studentProfileId)}`, body),
  assignStudentClass: (schoolId: string, studentProfileId: string, body: { classId?: string; departmentId?: string }) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/students/${encodeURIComponent(studentProfileId)}/assignment`, body),
  parseImportFile: (schoolId: string, body: { fileBase64: string; fileName: string; mimeType?: string }) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/students/parse-import-file`, body),
  /** Rows that already exist are skipped server-side; returns a background job. */
  bulkImportStudents: (
    schoolId: string,
    students: any[],
    mappings?: { classMappings?: ImportNameMappings; departmentMappings?: ImportNameMappings },
  ) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/students/bulk-import`, {
      students,
      background: true,
      ...(mappings?.classMappings ? { classMappings: mappings.classMappings } : {}),
      ...(mappings?.departmentMappings ? { departmentMappings: mappings.departmentMappings } : {}),
    }),
  /** Lists class / department names in the rows that don't exist in the school yet. */
  previewStudentImport: (
    schoolId: string,
    rows: Array<{ className?: string; departmentName?: string }>,
  ) =>
    webApiClient.post<{
      unknownClasses: ImportPreviewUnknown[];
      unknownDepartments: ImportPreviewUnknown[];
    }>(`/schools/${encodeURIComponent(schoolId)}/students/import-preview`, { rows }),
  regenerateParentCode: (schoolId: string, studentProfileId: string) =>
    webApiClient.post<{ parentLinkCode: string }>(
      `/schools/${encodeURIComponent(schoolId)}/students/${encodeURIComponent(studentProfileId)}/parent-code/regenerate`,
      {},
    ),

  staff: (schoolId: string) =>
    webApiClient.getRaw<any>(`/schools/${encodeURIComponent(schoolId)}/staff`),
  staffDetails: (schoolId: string, staffProfileId: string) =>
    webApiClient.getRaw<any>(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(staffProfileId)}`),
  createStaff: (schoolId: string, body: any) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/staff`, body),
  /** Queues a background job; returns `{ success, queued, jobId, job }`. */
  bulkImportStaff: (
    schoolId: string,
    teachers: Array<{
      fullName: string;
      email?: string;
      phoneNumber?: string;
      staffId?: string;
      title?: string;
      gender?: string;
      employmentType?: string;
      sourceRow?: number;
    }>,
  ) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/staff/bulk-import`, {
      teachers,
      background: true,
    }),
  bulkImportJobs: (schoolId: string, kind?: "STUDENTS" | "STAFF") =>
    webApiClient.getRaw<{
      success: boolean;
      jobs: BulkImportJobSummary[];
      runningCount: number;
    }>(
      `/schools/${encodeURIComponent(schoolId)}/bulk-imports${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`,
    ),
  bulkImportJobDetail: (schoolId: string, jobId: string) =>
    webApiClient.getRaw<{
      success: boolean;
      job: BulkImportJobSummary;
      failedRows: BulkImportFailedRow[];
      slips: any[];
      slipsExpired: boolean;
      /** Set once these failed rows have been retried in another job. */
      retryJobId?: string | null;
    }>(
      `/schools/${encodeURIComponent(schoolId)}/bulk-imports/${encodeURIComponent(jobId)}`,
    ),
  retryBulkImportJob: (
    schoolId: string,
    jobId: string,
    mode: "RETRYABLE" | "ALL" = "RETRYABLE",
    /** Corrected rows, keyed by the failed row's reported row number; retried in either mode. */
    rows?: Array<{ row: number; data: Record<string, unknown> }>,
  ) =>
    webApiClient.post<{
      success: boolean;
      queued: boolean;
      jobId: string;
      job: BulkImportJobSummary;
    }>(
      `/schools/${encodeURIComponent(schoolId)}/bulk-imports/${encodeURIComponent(jobId)}/retry`,
      rows?.length ? { mode, rows } : { mode },
    ),
  updateStaff: (schoolId: string, staffProfileId: string, body: any) =>
    webApiClient.patch(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(staffProfileId)}`, body),
  assignStaffCourses: (schoolId: string, staffProfileId: string, body: { subjectIds?: string[]; classIds?: string[]; formClassIds?: string[]; handlesAllSubjects?: boolean }) =>
    webApiClient.post(`/schools/${encodeURIComponent(schoolId)}/staff/${encodeURIComponent(staffProfileId)}/assignments`, body),
  resetMemberPassword: (schoolId: string, userId: string) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(userId)}/reset-password`, {}),
  uploadMemberAvatar: (schoolId: string, userId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return webApiClient.post<any>(
      `/schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(userId)}/avatar`,
      form,
    );
  },
  removeMemberAvatar: (schoolId: string, userId: string) =>
    webApiClient.delete<any>(`/schools/${encodeURIComponent(schoolId)}/members/${encodeURIComponent(userId)}/avatar`),

  // Lesson notes history (read-only)
  lessonNotes: (
    schoolId: string,
    filters: {
      classId?: string;
      subjectId?: string;
      teacherId?: string;
      termId?: string;
      sessionId?: string;
      search?: string;
      take?: number;
      skip?: number;
    },
  ) => {
    const q = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== "") q.set(k, String(v));
    });
    return webApiClient.get<{
      items: any[];
      total: number;
      take: number;
      skip: number;
      termFilterApplied: boolean;
      termFilterIgnored: boolean;
    }>(`/schools/${encodeURIComponent(schoolId)}/lesson-notes${q.toString() ? `?${q.toString()}` : ""}`);
  },
  lessonNote: (schoolId: string, noteId: string) =>
    webApiClient.get<any>(`/schools/${encodeURIComponent(schoolId)}/lesson-notes/${encodeURIComponent(noteId)}`),

  // Exam papers sent by teachers for approval
  examPapers: (
    schoolId: string,
    filters: {
      status?: "PENDING_REVIEW" | "CHANGES_REQUESTED" | "APPROVED" | "ALL";
      classId?: string;
      subjectId?: string;
      teacherId?: string;
      sessionId?: string;
      termId?: string;
      search?: string;
      take?: number;
      skip?: number;
    },
  ) => {
    const q = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v) !== "") q.set(k, String(v));
    });
    return webApiClient.get<{
      items: ExamPaperListItem[];
      total: number;
      take: number;
      skip: number;
      statusCounts: { PENDING_REVIEW: number; CHANGES_REQUESTED: number; APPROVED: number };
    }>(`/schools/${encodeURIComponent(schoolId)}/exam-papers${q.toString() ? `?${q.toString()}` : ""}`);
  },
  examPaper: (schoolId: string, id: string) =>
    webApiClient.get<ExamPaperView>(`/schools/${encodeURIComponent(schoolId)}/exam-papers/${encodeURIComponent(id)}`),
  updateExamPaper: (schoolId: string, id: string, body: UpdateExamPaperBody) =>
    webApiClient.patch<ExamPaperView>(`/schools/${encodeURIComponent(schoolId)}/exam-papers/${encodeURIComponent(id)}`, body),
  approveExamPaper: (schoolId: string, id: string, note?: string) =>
    webApiClient.post<ExamPaperView>(
      `/schools/${encodeURIComponent(schoolId)}/exam-papers/${encodeURIComponent(id)}/approve`,
      note ? { note } : {},
    ),
  requestExamPaperChanges: (schoolId: string, id: string, note: string) =>
    webApiClient.post<ExamPaperView>(
      `/schools/${encodeURIComponent(schoolId)}/exam-papers/${encodeURIComponent(id)}/request-changes`,
      { note },
    ),

  // Sessions, Terms, Analytics, Broadsheet, Grading Settings, Calendar, Rankings
  terms: (schoolId: string) =>
    webApiClient.get<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/terms`),
  createSession: (schoolId: string, body: { name: string; makeCurrent?: boolean }) =>
    webApiClient.post<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/sessions`, body),
  createTerm: (schoolId: string, sessionId: string, body: { name: string; makeCurrent?: boolean }) =>
    webApiClient.post<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/sessions/${encodeURIComponent(sessionId)}/terms`, body),
  activateTerm: (schoolId: string, termId: string) =>
    webApiClient.patch<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/terms/${encodeURIComponent(termId)}/activate`, {}),
  updateTermStatus: (schoolId: string, termId: string, body: { isEnabled?: boolean; isClosed?: boolean }) =>
    webApiClient.patch<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/terms/${encodeURIComponent(termId)}/status`, body),
  sessionAnalytics: (schoolId: string, params?: { sessionId?: string; termId?: string; classId?: string }) => {
    const q = new URLSearchParams();
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.termId) q.set("termId", params.termId);
    if (params?.classId) q.set("classId", params.classId);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/analytics${qs}`);
  },
  /** Fees + new intake for a session (termId empty) or one term. details=true adds who joined. */
  termSnapshot: (schoolId: string, params?: { sessionId?: string; termId?: string; details?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.termId) q.set("termId", params.termId);
    if (params?.details) q.set("details", "1");
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<TermSnapshot>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/analytics/term-snapshot${qs}`);
  },
  broadsheet: (classId: string, termId?: string) =>
    webApiClient.get<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/broadsheet${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`),
  publishClassResults: (classId: string, body: { termId?: string; published: boolean }) =>
    webApiClient.post<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/publish`, body),
  draftAllRemarks: (classId: string, body: { termId?: string; overwriteExisting?: boolean; tone?: string }) =>
    webApiClient.post<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/draft-all-remarks`, body, { timeoutMs: 120_000 }),
  draftStudentRemarks: (classId: string, studentId: string, body: { termId?: string; tone?: string }) =>
    webApiClient.post<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/draft-remarks`, body, { timeoutMs: 60_000 }),
  updateStudentRemarks: (classId: string, studentId: string, body: { termId?: string; teacherRemark?: string; principalRemark?: string }) =>
    webApiClient.patch<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/remarks`, body),
  studentReportCard: (classId: string, studentId: string, termId?: string) =>
    webApiClient.get<any>(`/assessments-grading/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}/report-card${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`),

  gradingConfig: (schoolId: string) =>
    webApiClient.get<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/config`),
  updateGradingConfig: (schoolId: string, body: any) =>
    webApiClient.patch<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/config`, body),

  calendar: (schoolId: string, termId?: string) =>
    webApiClient.get<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/calendar${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`),
  updateTermDates: (schoolId: string, termId: string, body: { startDate?: string | null; endDate?: string | null; nextTermResumesDate?: string | null }) =>
    webApiClient.patch<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/terms/${encodeURIComponent(termId)}/dates`, body),
  createCalendarEvent: (schoolId: string, termId: string, body: { title: string; type: string; startDate: string; endDate?: string; description?: string }) =>
    webApiClient.post<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/terms/${encodeURIComponent(termId)}/calendar-events`, body),
  deleteCalendarEvent: (schoolId: string, eventId: string) =>
    webApiClient.delete<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/calendar-events/${encodeURIComponent(eventId)}`),

  liveRankings: (
    schoolId: string,
    params?: {
      scope?: string;
      termId?: string;
      sessionId?: string;
      classId?: string;
      combinedKey?: string;
      subjectId?: string;
      departmentId?: string;
      unitId?: string;
      metricMode?: "SEMESTER_GPA" | "CUMULATIVE_CGPA";
      levelCode?: string;
    },
  ) => {
    const q = new URLSearchParams();
    if (params?.scope) q.set("scope", params.scope);
    if (params?.termId) q.set("termId", params.termId);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.classId) q.set("classId", params.classId);
    if (params?.combinedKey) q.set("combinedKey", params.combinedKey);
    if (params?.subjectId) q.set("subjectId", params.subjectId);
    if (params?.departmentId) q.set("departmentId", params.departmentId);
    if (params?.unitId) q.set("unitId", params.unitId);
    if (params?.metricMode) q.set("metricMode", params.metricMode);
    if (params?.levelCode) q.set("levelCode", params.levelCode);
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any>(`/assessments-grading/schools/${encodeURIComponent(schoolId)}/live-rankings${qs}`);
  },

  // Promotions
  promotionsOverview: (
    schoolId?: string,
    params?: { sessionId?: string; passMarkPercent?: number; trialMarkPercent?: number },
  ) => {
    const q = new URLSearchParams();
    if (schoolId) q.set("schoolId", schoolId);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.passMarkPercent !== undefined) q.set("passMarkPercent", String(params.passMarkPercent));
    if (params?.trialMarkPercent !== undefined) q.set("trialMarkPercent", String(params.trialMarkPercent));
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any>(`/promotions/overview${qs}`);
  },
  promotionPreview: (
    classId: string,
    params?: { schoolId?: string; sessionId?: string; passMarkPercent?: number; trialMarkPercent?: number },
  ) => {
    const q = new URLSearchParams();
    if (params?.schoolId) q.set("schoolId", params.schoolId);
    if (params?.sessionId) q.set("sessionId", params.sessionId);
    if (params?.passMarkPercent !== undefined) q.set("passMarkPercent", String(params.passMarkPercent));
    if (params?.trialMarkPercent !== undefined) q.set("trialMarkPercent", String(params.trialMarkPercent));
    const qs = q.toString() ? `?${q.toString()}` : "";
    return webApiClient.get<any>(`/promotions/classes/${encodeURIComponent(classId)}/preview${qs}`);
  },
  executeClassPromotion: (body: {
    classId: string;
    targetClassId?: string;
    targetClassName?: string;
    sessionId?: string;
    passMarkPercent?: number;
    trialMarkPercent?: number;
    autoCreateTargetClass?: boolean;
    cloneSourceSubjects?: boolean;
    autoIssueNewClassFees?: boolean;
    markAsGraduating?: boolean;
    toSessionName?: string;
    notes?: string;
    overrides?: Array<{
      studentId: string;
      decision: "PROMOTED" | "ON_TRIAL" | "REPEATED" | "GRADUATED";
      targetClassId?: string;
      targetClassName?: string;
      note?: string;
    }>;
  }) => webApiClient.post<any>("/promotions/execute-class", body),
  executeSchoolRollover: (body: {
    sessionId?: string;
    passMarkPercent?: number;
    trialMarkPercent?: number;
    autoCreateMissingClasses?: boolean;
    cloneSourceSubjects?: boolean;
    autoIssueNewClassFees?: boolean;
    createNextSessionName?: string;
    classIds?: string[];
    notes?: string;
    overrides?: Array<{
      studentId: string;
      decision: "PROMOTED" | "ON_TRIAL" | "REPEATED" | "GRADUATED";
      targetClassId?: string;
      targetClassName?: string;
      note?: string;
    }>;
  }) => webApiClient.post<any>("/promotions/execute-school-rollover", body),
  promotionBatches: () =>
    webApiClient.get<any[]>("/promotions/batches"),
  undoPromotionBatch: (batchId: string) =>
    webApiClient.post<any>(`/promotions/batches/${encodeURIComponent(batchId)}/undo`, {}),

  // Parents, Circulars, Broadcasts, Admissions, Ads, Vacancies, SUG Continuity, Settings
  schoolParents: (search?: string) =>
    webApiClient.getRaw<any>(`/portals/school-parents${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  provisionParent: (body: any) =>
    webApiClient.post<any>("/portals/school-parents/provision", body),
  autoProvisionParents: (body?: { classId?: string; defaultPassword?: string }) =>
    webApiClient.post<any>("/portals/school-parents/auto-provision", body || {}),
  resetParentPassword: (parentId: string, body?: { password?: string }) =>
    webApiClient.post<any>(`/portals/school-parents/${encodeURIComponent(parentId)}/reset-password`, body || {}),
  unlinkParentChild: (linkId: string) =>
    webApiClient.delete<any>(`/portals/school-parents/links/${encodeURIComponent(linkId)}`),

  circulars: (category?: string) =>
    webApiClient.getRaw<any>(`/portals/circulars${category ? `?category=${encodeURIComponent(category)}` : ""}`),
  createCircular: (body: {
    title: string;
    body: string;
    category?: string;
    targetAudience?: string;
    classId?: string;
    isPinned?: boolean;
    channels?: string[];
  }) => webApiClient.post<any>("/portals/circulars", body),
  deleteCircular: (id: string) =>
    webApiClient.delete<any>(`/portals/circulars/${encodeURIComponent(id)}`),

  adminBroadcasts: () => webApiClient.get<any>("/portals/admin-broadcasts"),
  schoolApplications: (status?: string) =>
    webApiClient.getRaw<any>(`/portals/admissions/school-applications${status && status !== "ALL" ? `?status=${encodeURIComponent(status)}` : ""}`),
  reviewApplication: (id: string, body: { status: "ACCEPTED" | "REJECTED" | "UNDER_REVIEW" | "SUBMITTED"; adminDecisionNotes?: string }) =>
    webApiClient.patch<any>(`/portals/admissions/school-applications/${encodeURIComponent(id)}/review`, body),
  schoolDirectoryProfile: (schoolId: string) =>
    webApiClient.getRaw<any>(`/portals/schools-directory/${encodeURIComponent(schoolId)}`),
  updateDirectoryProfile: (body: any) =>
    webApiClient.patch<any>("/portals/schools-directory/my-school/profile", body),

  myAds: () => webApiClient.getRaw<any>("/portals/school-ads/mine"),
  createAd: (body: any) => webApiClient.post<any>("/portals/school-ads", body),
  updateAd: (id: string, body: any) => webApiClient.patch<any>(`/portals/school-ads/${encodeURIComponent(id)}`, body),
  generateAdBanner: (body: any) => webApiClient.post<any>("/portals/school-ads/generate-banner", body, { timeoutMs: 90_000 }),
  deleteAd: (id: string) => webApiClient.delete<any>(`/portals/school-ads/${encodeURIComponent(id)}`),

  vacancies: () => webApiClient.getRaw<any>("/portals/school-vacancies"),
  createVacancy: (body: any) => webApiClient.post<any>("/portals/school-vacancies", body),
  deleteVacancy: (id: string) => webApiClient.delete<any>(`/portals/school-vacancies/${encodeURIComponent(id)}`),

  sugOverview: (schoolId?: string) =>
    webApiClient.get<any>(`/sug/overview${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`),
  sugCampaigns: (schoolId: string) =>
    webApiClient.get<any>(`/schools/${encodeURIComponent(schoolId)}/sug/campaigns`),
  createSugCampaign: (schoolId: string, body: any) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/sug/campaigns`, body),
  continuityStatus: (schoolId: string) =>
    webApiClient.get<any>(`/schools/${encodeURIComponent(schoolId)}/continuity-status`),
  updateContinuityStatus: (schoolId: string, body: any) =>
    webApiClient.patch<any>(`/schools/${encodeURIComponent(schoolId)}/continuity-status`, body),

  updateSettings: (schoolId: string, body: any) =>
    webApiClient.patch<any>(`/schools/${encodeURIComponent(schoolId)}/settings`, body),
  revealSecret: (schoolId: string, adminPassword: string) =>
    webApiClient.post<any>(`/schools/${encodeURIComponent(schoolId)}/reveal-secret`, { adminPassword }),
};
