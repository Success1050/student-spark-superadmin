import { del, get, set } from "idb-keyval";
import { webApiClient } from "./web-client";

/* -------------------------------------------------------------------------- */
/* Educative Games Arcade                                                     */
/* -------------------------------------------------------------------------- */

export const arcadeApi = {
  overview: () => webApiClient.get<any>("/games/overview"),
  access: () => webApiClient.get<any[]>("/games/access"),
  studyProfile: () => webApiClient.get<any>("/games/study-profile"),
  stats: () => webApiClient.get<any>("/games/stats"),
  leaderboard: (schoolId?: string) =>
    webApiClient.get<any>(
      `/games/leaderboard${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  ladder: () => webApiClient.get<any>("/games/ladder"),
  generateSolo: (payload: {
    mode:
      | "MEMORY_MATCH"
      | "CONCEPT_SCRAMBLE"
      | "SPEED_MATH"
      | "QUIZ"
      | "ORDER_IT"
      | "TRUE_FALSE";
    noteId?: string;
    courseCode?: string;
    difficulty?: "EASY" | "MEDIUM" | "HARD";
    focus?: string;
    pairCount?: number;
    rounds?: number;
    questionCount?: number;
    timeLimitSeconds?: number;
    topics?: string[];
  }) =>
    webApiClient.post<any>("/games/solo/generate", payload, {
      timeoutMs: 75_000,
    }),
  submitSolo: (payload: {
    mode:
      | "MEMORY_MATCH"
      | "CONCEPT_SCRAMBLE"
      | "SPEED_MATH"
      | "QUIZ"
      | "ORDER_IT"
      | "TRUE_FALSE";
    score: number;
    accuracy: number;
    timeSpentSeconds: number;
    noteId?: string;
    details?: Record<string, any>;
  }) => webApiClient.post<any>("/games/solo/submit", payload),
  createBattle: (payload: { noteId?: string; category?: string }) =>
    webApiClient.post<any>("/games/battle/create", payload),
  joinBattle: (inviteCode: string) =>
    webApiClient.post<any>("/games/battle/join", { inviteCode }),
  groupPolicy: () => webApiClient.get<any>("/games/group/policy"),
};

/* -------------------------------------------------------------------------- */
/* Study Communities & DMs                                                    */
/* -------------------------------------------------------------------------- */

export const communitiesApi = {
  hub: () => webApiClient.get<any>("/communities/hub"),
  create: (dto: {
    name: string;
    description?: string;
    zone?: "MY_CAMPUS" | "CROSS_SCHOOL";
    category?: string;
  }) => webApiClient.post<any>("/communities", dto),
  createChannel: (
    communityId: string,
    dto: { name: string; description?: string; type?: string },
  ) =>
    webApiClient.post<any>(
      `/communities/${encodeURIComponent(communityId)}/channels`,
      dto,
    ),
  setMuted: (communityId: string, muted: boolean) =>
    webApiClient.post<any>(
      `/communities/${encodeURIComponent(communityId)}/mute`,
      { muted },
    ),
  join: (communityId: string) =>
    webApiClient.post<any>(`/communities/${communityId}/join`, {}),
  joinCode: (inviteCode: string) =>
    webApiClient.post<any>("/communities/join-code", { inviteCode }),
  leave: (communityId: string) =>
    webApiClient.post<any>(`/communities/${communityId}/leave`, {}),
  getChannelMessages: (channelId: string) =>
    webApiClient.get<any>(`/communities/channels/${channelId}/messages?limit=50`),
  sendChannelMessage: (
    channelId: string,
    dto: {
      content: string;
      attachmentType?: "IMAGE" | "DOCUMENT" | "VOICE" | "GAME_INVITE";
      attachmentMeta?: Record<string, any>;
      replyToId?: string;
    },
  ) => webApiClient.post<any>(`/communities/channels/${channelId}/messages`, dto),
  markChannelRead: (channelId: string) =>
    webApiClient.post<any>(`/communities/channels/${channelId}/read`, {}),
  reactMessage: (messageId: string, emoji: string) =>
    webApiClient.post<any>(`/communities/messages/${messageId}/react`, { emoji }),
  togglePin: (messageId: string) =>
    webApiClient.post<any>(`/communities/messages/${encodeURIComponent(messageId)}/pin`, {}),
  deleteMessage: (messageId: string) =>
    webApiClient.delete<any>(`/communities/messages/${encodeURIComponent(messageId)}`),
  uploadMedia: (dto: {
    base64: string;
    fileName: string;
    mimeType: string;
    kind: "IMAGE" | "DOCUMENT" | "AUDIO" | "VOICE";
    durationMs?: number;
  }) => webApiClient.post<any>("/communities/upload-media", dto),
  discoverPeers: (
    search?: string,
    scope?: "ALL" | "MY_CAMPUS" | "OTHER_SCHOOLS",
  ) => {
    const sp = new URLSearchParams();
    if (search?.trim()) sp.append("search", search.trim());
    if (scope && scope !== "ALL") sp.append("scope", scope);
    const qs = sp.toString();
    return webApiClient.get<any[]>(`/communities/peers${qs ? `?${qs}` : ""}`);
  },
  listDms: () => webApiClient.get<any[]>("/communities/dms"),
  startDm: (recipientId: string) =>
    webApiClient.post<any>("/communities/dms", { recipientId }),
  getDmMessages: (conversationId: string) =>
    webApiClient.get<any>(`/communities/dms/${conversationId}/messages?limit=50`),
  sendDmMessage: (
    conversationId: string,
    dto: {
      content: string;
      attachmentType?: "IMAGE" | "DOCUMENT" | "VOICE" | "GAME_INVITE";
      attachmentMeta?: Record<string, any>;
    },
  ) => webApiClient.post<any>(`/communities/dms/${conversationId}/messages`, dto),
};

/* -------------------------------------------------------------------------- */
/* Inter-School Olympiads & Tournaments                                       */
/* -------------------------------------------------------------------------- */

export const tournamentsApi = {
  hub: (schoolId?: string) =>
    webApiClient.get<any>(
      `/tournaments/hub${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  create: (
    dto: {
      title: string;
      description?: string;
      subjectArea: string;
      questionBankKey?: "ENGINEERING_CS" | "SECONDARY_STEM" | "NATIONAL_SCHOLARS";
      targetInstitutionTypes?: string[];
      allowedDepartments?: string[];
      allowedLevels?: string[];
      allowIndependentLearners?: boolean;
      maxParticipantsPerSchool?: number;
      requireAdminApproval?: boolean;
      secondsPerQuestion?: number;
      maxTabSwitchesAllowed?: number;
      prizePoolText?: string;
      status?: "REGISTRATION_OPEN" | "LIVE" | "DRAFT";
    },
    schoolId?: string,
  ) =>
    webApiClient.post<any>(
      `/tournaments${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
      dto,
    ),
  detail: (id: string, schoolId?: string) =>
    webApiClient.get<any>(
      `/tournaments/${id}${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  updateStatus: (
    id: string,
    status: "DRAFT" | "REGISTRATION_OPEN" | "LIVE" | "COMPLETED" | "CANCELLED",
  ) => webApiClient.patch<any>(`/tournaments/${id}/status`, { status }),
  schoolRoster: (id: string, schoolId?: string) =>
    webApiClient.get<any>(
      `/tournaments/${id}/school-roster${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
    ),
  registerStudents: (id: string, studentIds: string[], schoolId?: string) =>
    webApiClient.post<any>(
      `/tournaments/${id}/register-students${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`,
      { studentIds },
    ),
  approveEntry: (id: string, entryId: string) =>
    webApiClient.post<any>(`/tournaments/${id}/entries/${entryId}/approve`, {}),
  withdrawEntry: (id: string, entryId: string) =>
    webApiClient.delete<any>(`/tournaments/${id}/entries/${entryId}`),
  join: (id: string) => webApiClient.post<any>(`/tournaments/${id}/join`, {}),
  startAttempt: (id: string) =>
    webApiClient.post<any>(`/tournaments/${id}/start-attempt`, {}),
  submitAnswer: (
    id: string,
    dto: { questionId: string; selectedIndex: number; responseTimeMs: number },
  ) => webApiClient.post<any>(`/tournaments/${id}/submit-answer`, dto),
  reportAntiCheat: (
    id: string,
    dto: { eventType: "APP_BACKGROUND" | "SCREEN_BLUR" | "SUSPICIOUS_TIMING"; detail?: string },
  ) => webApiClient.post<any>(`/tournaments/${id}/anti-cheat`, dto),
  cheer: (id: string, dto: { message?: string; emoji?: string }) =>
    webApiClient.post<any>(`/tournaments/${id}/cheer`, dto),
};

/* -------------------------------------------------------------------------- */
/* E-Library, Bookstore & DRM Reader (with IndexedDB offline storage)         */
/* -------------------------------------------------------------------------- */

const OFFLINE_BOOKS_KEY = (uid?: string) => `studentspark_downloaded_ebooks_${uid || "default"}`;
const OFFLINE_DRM_KEY = (uid: string | undefined, bookId: string) =>
  `studentspark_drm_content_${uid || "default"}_${bookId}`;
const OFFLINE_PDF_KEY = (uid: string | undefined, bookId: string) =>
  `studentspark_offline_pdf_${uid || "default"}_${bookId}`;

export const elibraryApi = {
  list: (params?: { shelf?: string; search?: string }) => {
    const sp = new URLSearchParams();
    if (params?.shelf && params.shelf !== "DOWNLOADED") sp.append("shelf", params.shelf);
    if (params?.search?.trim()) sp.append("search", params.search.trim());
    const qs = sp.toString();
    return webApiClient.get<any[]>(`/marketplace/items${qs ? `?${qs}` : ""}`);
  },
  initPurchase: (bookId: string, userId?: string) =>
    webApiClient.post<any>(`/marketplace/items/${bookId}/purchase/init`, { userId }),
  verifyPurchase: (bookId: string, paystackReference: string, userId?: string) =>
    webApiClient.post<any>(`/marketplace/items/${bookId}/purchase/verify`, {
      paystackReference,
      userId,
    }),
  readerAccess: (bookId: string, userId?: string) =>
    webApiClient.get<any>(
      `/marketplace/items/${bookId}/reader-access${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`,
    ),
  saveOffline: async (userId: string | undefined, book: any, drm: any) => {
    const list = (await get<any[]>(OFFLINE_BOOKS_KEY(userId))) || [];
    const next = [book, ...list.filter((b) => b.id !== book.id)];
    await set(OFFLINE_BOOKS_KEY(userId), next);
    await set(OFFLINE_DRM_KEY(userId, book.id), drm);
  },
  removeOffline: async (userId: string | undefined, bookId: string) => {
    const list = (await get<any[]>(OFFLINE_BOOKS_KEY(userId))) || [];
    await set(
      OFFLINE_BOOKS_KEY(userId),
      list.filter((b) => b.id !== bookId),
    );
    await del(OFFLINE_DRM_KEY(userId, bookId));
    await del(OFFLINE_PDF_KEY(userId, bookId));
  },
  getOfflineBooks: async (userId?: string) =>
    (await get<any[]>(OFFLINE_BOOKS_KEY(userId))) || [],
  getOfflineDrm: async (userId: string | undefined, bookId: string) =>
    (await get<any>(OFFLINE_DRM_KEY(userId, bookId))) || null,
  saveOfflinePdf: async (
    userId: string | undefined,
    bookId: string,
    bytes: ArrayBuffer,
  ) => {
    await set(OFFLINE_PDF_KEY(userId, bookId), bytes);
  },
  getOfflinePdf: async (
    userId: string | undefined,
    bookId: string,
  ): Promise<ArrayBuffer | null> => (await get<ArrayBuffer>(OFFLINE_PDF_KEY(userId, bookId))) || null,
};

/* -------------------------------------------------------------------------- */
/* Campus Hub: Attendance, Results, Fees, Course Rep, SUG, Rankings, Calendar */
/* -------------------------------------------------------------------------- */

export const campusApi = {
  /** Own attendance; pass `termId` to see a past term. */
  myAttendance: (termId?: string) =>
    webApiClient.get<any>(
      `/attendance/student/me${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`,
    ),
  checkInPin: (pinCode: string, subjectId?: string) =>
    webApiClient.post<any>("/attendance/check-in", { pinCode, subjectId }),
  /** Own results; parents pass a linked child's `studentId`. */
  myGrades: (termId?: string, studentId?: string) => {
    const params = new URLSearchParams();
    if (termId) params.append("termId", termId);
    if (studentId) params.append("studentId", studentId);
    const qs = params.toString();
    return webApiClient.get<any>(`/assessments-grading/student/my-grades${qs ? `?${qs}` : ""}`);
  },
  liveRankings: (schoolId: string) =>
    webApiClient.get<any>(`/assessments-grading/schools/${schoolId}/live-rankings`),
  calendar: (schoolId: string) =>
    webApiClient.get<any>(`/assessments-grading/schools/${schoolId}/calendar`),
  myInvoices: (params?: { studentId?: string; schoolId?: string; status?: string }) => {
    const sp = new URLSearchParams();
    if (params?.studentId) sp.append("studentId", params.studentId);
    if (params?.schoolId) sp.append("schoolId", params.schoolId);
    if (params?.status) sp.append("status", params.status);
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return webApiClient.get<any[]>(`/finance/student/invoices${qs}`);
  },
  myClearance: (params?: { studentId?: string; schoolId?: string }) => {
    const sp = new URLSearchParams();
    if (params?.studentId) sp.append("studentId", params.studentId);
    if (params?.schoolId) sp.append("schoolId", params.schoolId);
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return webApiClient.get<any>(`/finance/student/clearance${qs}`);
  },
  paymentAccounts: (params?: { schoolId?: string; studentId?: string }) => {
    const sp = new URLSearchParams();
    if (params?.schoolId) sp.append("schoolId", params.schoolId);
    if (params?.studentId) sp.append("studentId", params.studentId);
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return webApiClient.get<any[]>(`/finance/accounts${qs}`);
  },
  initFeePaystack: (invoiceId: string, amountKobo?: number) =>
    webApiClient.post<any>("/finance/paystack/init", { invoiceId, amountKobo }),
  verifyFeePaystack: (invoiceId: string, paystackReference: string) =>
    webApiClient.post<any>(
      "/finance/paystack/verify",
      {
        invoiceId,
        paystackReference,
      },
      { timeoutMs: 35_000 },
    ),
  submitTransferEvidence: (dto: {
    invoiceId: string;
    payerName: string;
    payerBankName?: string;
    transferAmountKobo: number;
    proofBase64?: string;
    fileName?: string;
    submissionNotes?: string;
  }) => webApiClient.post<any>("/finance/transfer-evidence", dto),
  courseRepDashboard: () => webApiClient.get<any>("/course-rep/dashboard"),
  signAttendanceSlip: (slipCode: string) =>
    webApiClient.post<any>(
      `/course-rep/attendance-slip/${encodeURIComponent(slipCode)}/sign`,
      {},
    ),
  createAttendanceSlip: (dto: {
    classId: string;
    subjectId?: string;
    courseCode?: string;
    courseTitle?: string;
    venue?: string;
    validMinutes?: number;
  }) => webApiClient.post<any>("/course-rep/attendance-slip", dto),
  createCourseRepBroadcast: (dto: {
    classId: string;
    subjectId?: string;
    title: string;
    message: string;
    venue?: string;
    scheduledTime?: string;
    urgency?: "NORMAL" | "URGENT" | "CANCELLED";
  }) => webApiClient.post<any>("/course-rep/broadcast", dto),
  distributeSlide: (dto: {
    classId: string;
    subjectId?: string;
    courseCode?: string;
    title: string;
    description?: string;
    fileUrl?: string;
  }) => webApiClient.post<any>("/course-rep/distribute-slide", dto),
  sugOverview: (schoolId?: string) =>
    webApiClient.get<any>(`/sug/overview${schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : ""}`),
  castSugVote: (electionId: string, candidateId: string) =>
    webApiClient.post<any>(`/sug/elections/${electionId}/vote`, { candidateId }),
  createSugPost: (dto: { schoolId?: string; title: string; body: string; category?: string }) =>
    webApiClient.post<any>("/sug/posts", dto),
  submitSugWelfare: (dto: {
    schoolId?: string;
    category?: string;
    title: string;
    description: string;
  }) => webApiClient.post<any>("/sug/welfare", dto),
};

/* -------------------------------------------------------------------------- */
/* Subscriptions, Spark Credits, Referrals & Public Schools                   */
/* -------------------------------------------------------------------------- */

export const walletAndPlansApi = {
  plans: () => webApiClient.get<any>("/subscriptions/plans"),
  coverage: () => webApiClient.get<any>("/subscriptions/coverage"),
  requestSchoolRenewal: () =>
    webApiClient.post<any>("/subscriptions/request-school-renewal", {}),
  verifyPlanPaystack: (dto: {
    reference: string;
    userId: string;
    planType: string;
    billingCycle: "monthly" | "yearly";
  }) => webApiClient.post<any>("/api/verify-paystack", dto),
  creditsWallet: () => webApiClient.get<any>("/credits/wallet"),
  setCreditAutoUse: (enabled: boolean) =>
    webApiClient.post<any>("/credits/auto-use", { enabled }),
  verifyCreditPurchase: (dto: { reference: string; packId: string }) =>
    webApiClient.post<any>("/credits/purchase/verify", dto),
  referralOverview: () => webApiClient.get<any>("/referrals-wallet/overview"),
  referralHistory: () => webApiClient.get<any>("/referrals-wallet/history"),
  referredUsers: () => webApiClient.get<any[]>("/referrals-wallet/referred-users"),
  banks: () => webApiClient.get<any[]>("/referrals-wallet/banks"),
  resolveBank: (accountNumber: string, bankCode: string) =>
    webApiClient.post<any>("/referrals-wallet/resolve-account", {
      accountNumber,
      bankCode,
    }),
  requestWithdrawal: (dto: {
    amountKobo: number;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  }) => webApiClient.post<any>("/referrals-wallet/withdraw", dto),
  updateAvatar: (formData: FormData) =>
    webApiClient.post<any>("/users/me/avatar", formData),
  schoolsDirectory: (search?: string) =>
    webApiClient.get<any>(
      `/portals/schools-directory${search ? `?search=${encodeURIComponent(search)}` : ""}`,
    ),
};

/* -------------------------------------------------------------------------- */
/* Learning Access, Readiness & Game Hints                                    */
/* -------------------------------------------------------------------------- */

export type PremiumStudyFeature =
  | "exam_practice"
  | "timed_exam"
  | "spark_drill"
  | "topic_fix"
  | "ask_note"
  | "study_pack"
  | "model_answer"
  | "pq_scan"
  | "smart_reschedule"
  | "pq_find"
  | "focus_check"
  | "smart_plan";

export const learningApi = {
  access: () => webApiClient.get<any>("/learning/access"),
  readiness: () => webApiClient.get<any>("/learning/readiness"),
};

export const gameHintsApi = {
  wallet: () => webApiClient.get<any>("/games/hints/wallet"),
  useHint: () => webApiClient.post<any>("/games/hints/use", {}),
  verifyPurchase: (dto: { reference?: string; packId?: string }) =>
    webApiClient.post<any>("/games/hints/purchase/verify", dto),
};

export const opportunitiesApi = {
  getDetail: (id: string) =>
    webApiClient.get<any>(`/portals/feed/${encodeURIComponent(id)}`),
  /** Gated Apply / Email: free applies per day, then credits or a plan (super admin rule). Throws 403 when blocked. */
  apply: (id: string) =>
    webApiClient.post<{ applyUrl?: string | null; via?: string; freeLeft?: number; freeDaily?: number; creditsSpent?: number }>(
      `/portals/feed/${encodeURIComponent(id)}/apply`,
      {},
    ),
  trackApplyClick: (id: string) =>
    webApiClient.post<any>(`/portals/feed/${encodeURIComponent(id)}/click`, {}).catch(() => null),
};
