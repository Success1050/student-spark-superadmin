import { apiClient } from "./client";
import type {
  AdminJobDetail,
  AdminJobsResponse,
  AnalyticsRange,
  BillingEnforcementConfig,
  CreditSettings,
  CreditSummary,
  PremiumStudyRule,
  PremiumStudyRulesResponse,
  CredentialsHandoverPack,
  DashboardAnalyticsResponse,
  EnqueuedAdminJob,
  IndependentFeatureMeta,
  IndependentPlan,
  InstitutionBillingCycle,
  InstitutionDetailsResponse,
  ModuleCatalogItem,
  OnboardInstitutionPayload,
  PlatformSettingsResponse,
  RecommendedSetupResponse,
  RevenueLedgerResponse,
  SchoolUsersGrowthResponse,
  SubscriptionTier,
  SuperAdminOperatorRow,
  TierQuote,
  SuperAdminUser,
  SystemHealthResponse,
  UserFullDetailsResponse,
} from "@/lib/types/super-admin";

export const authApi = {
  login: async (payload: { email: string; password: string }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      requiresOtp: boolean;
      tempTicket?: string;
      maskedEmail?: string;
      message?: string;
      user?: SuperAdminUser;
      session?: { access_token: string; refresh_token: string; user: SuperAdminUser };
    }>("/super-admin/auth/login", payload);
    return data;
  },

  verifyOtp: async (payload: { tempTicket: string; code: string }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      user: SuperAdminUser;
      session: { access_token: string; refresh_token: string; user: SuperAdminUser };
    }>("/super-admin/auth/verify-otp", payload);
    return data;
  },

  resendOtp: async (tempTicket: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      tempTicket: string;
      maskedEmail: string;
      message: string;
    }>("/super-admin/auth/resend-otp", { tempTicket });
    return data;
  },

  me: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      user: SuperAdminUser;
    }>("/super-admin/auth/me");
    return data;
  },
};

export const analyticsApi = {
  getDashboard: async (range: AnalyticsRange = "30d") => {
    const { data } = await apiClient.get<DashboardAnalyticsResponse>(
      "/super-admin/analytics/dashboard",
      { params: { range } },
    );
    return data;
  },

  getUsersGrowthForSchool: async (
    schoolId: string,
    range: AnalyticsRange = "30d",
  ) => {
    const { data } = await apiClient.get<SchoolUsersGrowthResponse>(
      "/super-admin/analytics/users-growth",
      { params: { schoolId, range } },
    );
    return data;
  },
};

function imageFormData(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return formData;
}

const MULTIPART = { "Content-Type": "multipart/form-data" };

export const mediaApi = {
  /** Upload an image before the school exists (onboarding). */
  uploadImage: async (file: File, kind: "logo" | "avatar") => {
    const { data } = await apiClient.post<{ success: boolean; url: string }>(
      "/super-admin/uploads/image",
      imageFormData(file),
      { params: { kind }, headers: MULTIPART },
    );
    return data;
  },

  updateInstitutionLogo: async (schoolId: string, file: File) => {
    const { data } = await apiClient.post<{ success: boolean; logoUrl: string }>(
      `/super-admin/institutions/${schoolId}/logo`,
      imageFormData(file),
      { headers: MULTIPART },
    );
    return data;
  },

  removeInstitutionLogo: async (schoolId: string) => {
    const { data } = await apiClient.delete<{ success: boolean; logoUrl: null }>(
      `/super-admin/institutions/${schoolId}/logo`,
    );
    return data;
  },

  updateUserAvatar: async (userId: string, file: File) => {
    const { data } = await apiClient.post<{ success: boolean; avatarUrl: string }>(
      `/super-admin/users/${userId}/avatar`,
      imageFormData(file),
      { headers: MULTIPART },
    );
    return data;
  },

  removeUserAvatar: async (userId: string) => {
    const { data } = await apiClient.delete<{ success: boolean; avatarUrl: null }>(
      `/super-admin/users/${userId}/avatar`,
    );
    return data;
  },
};

export const institutionsApi = {
  list: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/institutions", { params });
    return data;
  },

  /**
   * Starts onboarding as a background job and returns immediately. The credentials
   * handover is fetched once from `jobsApi.getAdminJob` when the job is DONE;
   * validation problems (duplicate email, etc.) surface as a FAILED job.
   */
  onboard: async (payload: OnboardInstitutionPayload) => {
    const { data } = await apiClient.post<{ success: boolean; data: EnqueuedAdminJob }>(
      "/super-admin/institutions/onboard",
      payload,
    );
    return data.data;
  },

  getDetails: async (id: string) => {
    const { data } = await apiClient.get<InstitutionDetailsResponse>(
      `/super-admin/institutions/${id}`,
    );
    return data;
  },

  resendCredentials: async (
    id: string,
    payload: { resetPassword?: boolean; targetUserId?: string } = { resetPassword: true },
  ) => {
    const { data } = await apiClient.post<{
      success: boolean;
      message: string;
      credentialsHandover: CredentialsHandoverPack;
    }>(`/super-admin/institutions/${id}/resend-credentials`, payload);
    return data;
  },

  regenerateMasterKey: async (id: string) => {
    const { data } = await apiClient.post<{
      success: boolean;
      masterSecretKey: string;
      message: string;
    }>(`/super-admin/institutions/${id}/regenerate-master-key`);
    return data;
  },

  suspend: async (id: string, reason: string) => {
    const { data } = await apiClient.patch(`/super-admin/institutions/${id}/suspend`, {
      reason,
    });
    return data;
  },

  reactivate: async (id: string, notes?: string) => {
    const { data } = await apiClient.patch(
      `/super-admin/institutions/${id}/reactivate`,
      { notes },
    );
    return data;
  },

  listUsers: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/users", { params });
    return data;
  },

  getUserDetails: async (id: string) => {
    const { data } = await apiClient.get<UserFullDetailsResponse>(
      `/super-admin/users/${id}`,
    );
    return data;
  },

  updateUserStatus: async (
    id: string,
    payload: { status?: "ACTIVE" | "SUSPENDED"; resetPassword?: boolean },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/users/${id}/membership-status`,
      payload,
    );
    return data;
  },

  suspendUser: async (id: string, reason: string) => {
    const { data } = await apiClient.patch(`/super-admin/users/${id}/suspend`, {
      reason,
    });
    return data;
  },

  reactivateUser: async (id: string, notes?: string) => {
    const { data } = await apiClient.patch(
      `/super-admin/users/${id}/reactivate`,
      { notes },
    );
    return data;
  },
};

export const subscriptionsApi = {
  getCatalog: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      modules: ModuleCatalogItem[];
      grouped: {
        SHARED: ModuleCatalogItem[];
        TERTIARY_ONLY: ModuleCatalogItem[];
        NON_TERTIARY_ONLY: ModuleCatalogItem[];
      };
    }>("/super-admin/subscriptions/catalog");
    return data;
  },

  listTiers: async (institutionCategory?: string) => {
    const { data } = await apiClient.get<{
      success: boolean;
      tiers: SubscriptionTier[];
    }>("/super-admin/subscriptions/tiers", {
      params: institutionCategory ? { institutionCategory } : undefined,
    });
    return data;
  },

  createTier: async (payload: Partial<SubscriptionTier> & { code: string; name: string }) => {
    const { data } = await apiClient.post("/super-admin/subscriptions/tiers", payload);
    return data;
  },

  updateTier: async (id: string, payload: Partial<SubscriptionTier>) => {
    const { data } = await apiClient.patch(
      `/super-admin/subscriptions/tiers/${id}`,
      payload,
    );
    return data;
  },

  toggleTier: async (id: string, isActive: boolean) => {
    const { data } = await apiClient.patch(
      `/super-admin/subscriptions/tiers/${id}/toggle`,
      { isActive },
    );
    return data;
  },

  deleteTier: async (id: string) => {
    const { data } = await apiClient.delete(`/super-admin/subscriptions/tiers/${id}`);
    return data;
  },

  assign: async (payload: {
    tierId: string;
    schoolIds?: string[];
    institutionCategory?: "ALL" | "TERTIARY" | "NON_TERTIARY";
    billingCycle?: InstitutionBillingCycle;
    /** Number of terms (1-6) when billingCycle is "termly". */
    terms?: number;
    startDate?: string;
    endDate?: string;
    durationDays?: number;
    amountPaidNaira?: number;
    notes?: string;
  }) => {
    const { data } = await apiClient.post("/super-admin/subscriptions/assign", payload);
    return data;
  },

  setCustomModules: async (
    schoolId: string,
    payload: { modules: string[]; expiresAt?: string | null; notes?: string },
  ) => {
    const { data } = await apiClient.post(
      `/super-admin/subscriptions/institutions/${schoolId}/custom-modules`,
      payload,
    );
    return data;
  },

  renew: async (
    schoolId: string,
    payload: {
      durationDays?: number;
      billingCycle?: "monthly" | "yearly" | "termly";
      terms?: number;
      amountPaidNaira?: number;
      notes?: string;
    },
  ) => {
    const { data } = await apiClient.post(
      `/super-admin/subscriptions/institutions/${schoolId}/renew`,
      payload,
    );
    return data;
  },

  /** Price preview for a school (or a student count) on a tier. */
  quoteTier: async (
    tierId: string,
    params: {
      schoolId?: string;
      studentCount?: number;
      terms?: number;
      billingCycle?: InstitutionBillingCycle;
    },
  ) => {
    const { data } = await apiClient.get<TierQuote>(
      `/super-admin/subscriptions/tiers/${tierId}/quote`,
      { params },
    );
    return data;
  },

  /** dryRun: true previews the changes; false applies them. Never touches FREE LAUNCH MODE. */
  recommendedSetup: async (dryRun: boolean) => {
    const { data } = await apiClient.post<RecommendedSetupResponse>(
      "/super-admin/subscriptions/recommended-setup",
      { dryRun },
    );
    return data;
  },

  getHistory: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/subscriptions/history", {
      params,
    });
    return data;
  },

  getExpiring: async (daysAhead = 14) => {
    const { data } = await apiClient.get("/super-admin/subscriptions/expiring", {
      params: { daysAhead },
    });
    return data;
  },

  getEnforcement: async () => {
    const { data } = await apiClient.get<
      { success: boolean } & BillingEnforcementConfig
    >("/super-admin/subscriptions/enforcement");
    return data;
  },

  updateEnforcement: async (payload: Partial<BillingEnforcementConfig>) => {
    const { data } = await apiClient.patch<
      { success: boolean; message?: string } & BillingEnforcementConfig
    >("/super-admin/subscriptions/enforcement", payload);
    return data;
  },

  getIndependentCatalog: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      features: IndependentFeatureMeta[];
    }>("/super-admin/subscriptions/independent/catalog");
    return data;
  },

  listIndependentPlans: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      plans: IndependentPlan[];
    }>("/super-admin/subscriptions/independent/plans");
    return data;
  },

  updateIndependentPlan: async (id: string, payload: Record<string, any>) => {
    const { data } = await apiClient.patch(
      `/super-admin/subscriptions/independent/plans/${id}`,
      payload,
    );
    return data;
  },

  toggleIndependentPlan: async (id: string, isActive: boolean) => {
    const { data } = await apiClient.patch(
      `/super-admin/subscriptions/independent/plans/${id}/toggle`,
      { isActive },
    );
    return data;
  },

  assignIndependent: async (payload: {
    planCode: string;
    userIds?: string[];
    applyToAllIndependents?: boolean;
    billingCycle?: "monthly" | "yearly";
    startDate?: string;
    durationDays?: number;
    notes?: string;
  }) => {
    const { data } = await apiClient.post(
      "/super-admin/subscriptions/independent/assign",
      payload,
    );
    return data;
  },

  setIndependentCustomFeatures: async (
    userId: string,
    payload: { features: string[]; expiresAt?: string | null; notes?: string },
  ) => {
    const { data } = await apiClient.post(
      `/super-admin/subscriptions/independent/users/${userId}/custom-features`,
      payload,
    );
    return data;
  },
};

export const creditsApi = {
  getSettings: async () => {
    const { data } = await apiClient.get<{ success?: boolean } & CreditSettings>(
      "/super-admin/credits/settings",
    );
    return data;
  },

  updateSettings: async (
    payload: Partial<Pick<CreditSettings, "enabled" | "packs" | "costs">>,
  ) => {
    const { data } = await apiClient.put<{ success?: boolean } & CreditSettings>(
      "/super-admin/credits/settings",
      payload,
    );
    return data;
  },

  getSummary: async (days = 30) => {
    const { data } = await apiClient.get<CreditSummary>(
      "/super-admin/credits/summary",
      { params: { days } },
    );
    return data;
  },

  /** Gift (positive) or remove (negative) credits for one user. */
  grant: async (payload: {
    email?: string;
    userId?: string;
    credits: number;
    note?: string;
  }) => {
    const { data } = await apiClient.post<{ balance: number; delta: number }>(
      "/super-admin/credits/grant",
      payload,
    );
    return data;
  },
};

export type GateModeSA = "open" | "plan" | "credits" | "plan_or_credits";
export interface GateRuleSA {
  mode: GateModeSA;
  minPlan: "premium" | "pro";
  freeDaily: number;
  creditCost: number;
  schoolPlanCounts: boolean;
}
export type FeatureGateConfigSA = Record<string, Record<"independent" | "institution", GateRuleSA>>;
export interface FeatureGatesResponse {
  config: FeatureGateConfigSA;
  defaults: FeatureGateConfigSA;
  features: { key: string; label: string }[];
}

/** Feature access rules: publishing shelves, opportunity apply, partner invites. */
export const featureGatesAdminApi = {
  get: async () => {
    const { data } = await apiClient.get<FeatureGatesResponse>("/super-admin/credits/gates");
    return data;
  },
  save: async (config: FeatureGateConfigSA) => {
    const { data } = await apiClient.put<FeatureGatesResponse>("/super-admin/credits/gates", { config });
    return data;
  },
};

export type PersonalCoverageModeSA = "school_or_personal" | "personal_only";
export interface PersonalCoverageResponse {
  config: Record<string, PersonalCoverageModeSA>;
  defaults: Record<string, PersonalCoverageModeSA>;
  features: { key: string; label: string }[];
}

/** Who unlocks student features (chats, e-library, games, AI tools, olympiads) for school users. */
export const personalCoverageAdminApi = {
  get: async () => {
    const { data } = await apiClient.get<PersonalCoverageResponse>("/super-admin/credits/coverage");
    return data;
  },
  save: async (config: Record<string, PersonalCoverageModeSA>) => {
    const { data } = await apiClient.put<PersonalCoverageResponse>("/super-admin/credits/coverage", { config });
    return data;
  },
};

export const premiumStudyApi = {
  getRules: async () => {
    const { data } = await apiClient.get<PremiumStudyRulesResponse>(
      "/super-admin/premium-study/rules",
    );
    return data;
  },

  updateRules: async (rules: Record<string, PremiumStudyRule>) => {
    const { data } = await apiClient.put<PremiumStudyRulesResponse>(
      "/super-admin/premium-study/rules",
      { rules },
    );
    return data;
  },
};

export const commerceApi = {
  getRevenue: async (range: AnalyticsRange = "12m") => {
    const { data } = await apiClient.get<RevenueLedgerResponse>(
      "/super-admin/commerce/revenue",
      { params: { range } },
    );
    return data;
  },

  listWithdrawals: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/commerce/withdrawals", {
      params,
    });
    return data;
  },

  processWithdrawal: async (
    id: string,
    payload: {
      action: "PAY" | "APPROVE" | "REJECT";
      reason?: string;
      payoutMode?: "PAYSTACK" | "MANUAL";
    },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/commerce/withdrawals/${id}/process`,
      payload,
    );
    return data;
  },

  listMarketplaceItems: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/marketplace/items", {
      params,
    });
    return data;
  },

  uploadMarketplaceAsset: async (file: File, kind: "book" | "cover") => {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await apiClient.post<{
      success: boolean;
      filePath: string;
      url: string;
    }>("/super-admin/marketplace/upload-asset", formData, {
      params: { kind },
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },

  createPlatformBook: async (payload: Record<string, any>) => {
    const { data } = await apiClient.post("/super-admin/marketplace/items", payload);
    return data;
  },

  updateMarketplaceItem: async (id: string, payload: Record<string, any>) => {
    const { data } = await apiClient.patch(
      `/super-admin/marketplace/items/${id}`,
      payload,
    );
    return data;
  },

  reviewMarketplaceItem: async (
    id: string,
    payload: {
      action: "APPROVE" | "REJECT";
      priceNaira?: number;
      isFree?: boolean;
      reason?: string;
    },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/marketplace/items/${id}/review`,
      payload,
    );
    return data;
  },

  removeMarketplaceItem: async (
    id: string,
    payload: { reason: string; notifyUploader?: boolean },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/marketplace/items/${id}/remove`,
      payload,
    );
    return data;
  },

  hardDeleteMarketplaceItem: async (id: string) => {
    const { data } = await apiClient.delete(`/super-admin/marketplace/items/${id}`);
    return data;
  },

  triggerAiBookFetch: async (payload: {
    topic: string;
    institutionType?: string;
    providers?: string[];
    maxBooks?: number;
  }) => {
    const { data } = await apiClient.post("/super-admin/marketplace/ai-fetch", payload);
    return data;
  },

  listBookAiRuns: async () => {
    const { data } = await apiClient.get("/super-admin/marketplace/ai-runs");
    return data;
  },

  listAuditLogs: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/security/audit-logs", {
      params,
    });
    return data;
  },

  listOlympiads: async () => {
    const { data } = await apiClient.get("/super-admin/quality/olympiads");
    return data;
  },

  createNationalOlympiad: async (payload: Record<string, any>) => {
    const { data } = await apiClient.post("/super-admin/quality/olympiads", payload);
    return data;
  },

  updateOlympiadStatus: async (id: string, status: string) => {
    const { data } = await apiClient.patch(
      `/super-admin/quality/olympiads/${id}/status`,
      { status },
    );
    return data;
  },

  listWelfareTickets: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/operations/welfare-tickets", {
      params,
    });
    return data;
  },

  resolveWelfareTicket: async (
    id: string,
    payload: { status: string; resolutionNote: string },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/operations/welfare-tickets/${id}`,
      payload,
    );
    return data;
  },

  getSystemHealth: async () => {
    const { data } = await apiClient.get<SystemHealthResponse>(
      "/super-admin/operations/system-health",
    );
    return data;
  },
};

/** Background tasks started by the signed-in operator (last 24 h, newest first). */
export const jobsApi = {
  listAdminJobs: async () => {
    const { data } = await apiClient.get<{ success: boolean; data: AdminJobsResponse }>(
      "/super-admin/jobs",
    );
    return data.data;
  },

  /**
   * Job detail. For a DONE onboarding job the credentials are returned ONCE: the
   * server wipes them after this call, so later calls get `secret: null`.
   */
  getAdminJob: async (id: string) => {
    const { data } = await apiClient.get<{ success: boolean; data: AdminJobDetail }>(
      `/super-admin/jobs/${id}`,
    );
    return data.data;
  },
};

/**
 * The server wraps any reply that has no `success` field as { success, data, timestamp }.
 * Returns the inner payload for those, or the reply as-is otherwise.
 */
function unwrapPayload<T>(body: unknown): T {
  if (body && typeof body === "object" && "data" in body && "timestamp" in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export const commsApi = {
  triggerResearch: async (payload: {
    categories?: string[];
    customQuery?: string;
    maxPerSource?: number;
  }) => {
    const { data } = await apiClient.post<{
      success: boolean;
      started: boolean;
      alreadyRunning?: boolean;
      jobId?: string;
      message: string;
    }>("/super-admin/opportunities/research/trigger", payload);
    return data;
  },

  backfillOpportunityImages: async (limit = 30) => {
    const { data } = await apiClient.post<{
      success: boolean;
      scanned: number;
      updated: number;
      message: string;
    }>("/super-admin/opportunities/research/backfill-images", { limit });
    return data;
  },

  listResearchRuns: async () => {
    const { data } = await apiClient.get("/super-admin/opportunities/research/runs");
    return data;
  },

  listOpportunities: async (params: Record<string, any> = {}) => {
    const { data } = await apiClient.get("/super-admin/opportunities", { params });
    return data;
  },

  /** "Paste posts": AI turns pasted channel/email posts into opportunity drafts (nothing saved). */
  parseOpportunityText: async (payload: {
    text: string;
    sourceName?: string;
    defaultCategory?: string;
    /** "NEWS" keeps the whole paste as one news post (e.g. a headlines digest). */
    mode?: "OPPORTUNITIES" | "NEWS";
  }) => {
    const { data } = await apiClient.post("/super-admin/opportunities/parse-text", payload);
    return data as { success: boolean; sourceName: string | null; drafts: any[] };
  },

  /** Upload a picture or document for a post. Images come back as kind IMAGE. */
  uploadOpportunityFile: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await apiClient.post<{
      success: boolean;
      kind: "IMAGE" | "DOCUMENT";
      url: string;
      name: string;
    }>("/super-admin/opportunities/upload-file", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },

  createOpportunity: async (payload: Record<string, any>) => {
    const { data } = await apiClient.post("/super-admin/opportunities", payload);
    return data;
  },

  updateOpportunity: async (id: string, payload: Record<string, any>) => {
    const { data } = await apiClient.patch(`/super-admin/opportunities/${id}`, payload);
    return data;
  },

  approveOpportunity: async (
    id: string,
    payload: {
      targetScope?: string;
      targetSchoolIds?: string[];
      isPinned?: boolean;
      notifyUsers?: boolean;
    },
  ) => {
    const { data } = await apiClient.post(
      `/super-admin/opportunities/${id}/approve`,
      payload,
    );
    return data;
  },

  /** at: ISO time, or omit / "AUTO" for the next free posting time. */
  scheduleOpportunity: async (id: string, payload: { at?: string; notifyUsers?: boolean }) => {
    const { data } = await apiClient.post(`/super-admin/opportunities/${id}/schedule`, payload);
    return data as { success: boolean; scheduledFor: string };
  },

  unscheduleOpportunity: async (id: string) => {
    const { data } = await apiClient.post(`/super-admin/opportunities/${id}/unschedule`, {});
    return data;
  },

  scheduleManyOpportunities: async (ids: string[], notifyUsers = true) => {
    const { data } = await apiClient.post(`/super-admin/opportunities/schedule-many`, { ids, notifyUsers });
    return data as { success: boolean; results: Array<{ id: string; scheduledFor?: string; error?: string }> };
  },

  getPostScheduleSettings: async () => {
    const { data } = await apiClient.get(`/super-admin/opportunities/schedule-settings`);
    const s = unwrapPayload<{ slots?: string[]; perSlot?: number }>(data);
    return {
      slots: Array.isArray(s?.slots) && s.slots.length ? s.slots : ["08:00", "12:00", "18:00"],
      perSlot: Number(s?.perSlot) > 0 ? Number(s.perSlot) : 1,
    };
  },

  updatePostScheduleSettings: async (payload: { slots?: string[]; perSlot?: number }) => {
    const { data } = await apiClient.patch(`/super-admin/opportunities/schedule-settings`, payload);
    return data as { success: boolean; settings: { slots: string[]; perSlot: number } };
  },

  rejectOpportunity: async (id: string, reason?: string) => {
    const { data } = await apiClient.post(
      `/super-admin/opportunities/${id}/reject`,
      { reason },
    );
    return data;
  },

  archiveOpportunity: async (id: string) => {
    const { data } = await apiClient.patch(`/super-admin/opportunities/${id}/archive`);
    return data;
  },

  deleteOpportunity: async (id: string) => {
    const { data } = await apiClient.delete(`/super-admin/opportunities/${id}`);
    return data;
  },

  sendBroadcast: async (payload: {
    subject: string;
    body: string;
    priority?: "NORMAL" | "IMPORTANT" | "URGENT";
    targetScope: "ALL_ADMINS" | "TERTIARY_ADMINS" | "NON_TERTIARY_ADMINS" | "SPECIFIC_SCHOOLS";
    targetSchoolIds?: string[];
    channels?: string[];
  }) => {
    const { data } = await apiClient.post("/super-admin/broadcasts/admins", payload);
    return data;
  },

  /** Announcement to any audience (everyone, independents, newly joined, school members by role...). */
  sendAnnouncement: async (payload: AnnouncementPayload) => {
    const { data } = await apiClient.post("/super-admin/broadcasts/announce", payload);
    return data as { success: boolean; message: string };
  },
  previewAnnouncementAudience: async (payload: AnnouncementAudiencePayload) => {
    const { data } = await apiClient.post("/super-admin/broadcasts/preview-audience", payload);
    return data as { success: boolean; count: number };
  },
  getWelcomeMessage: async () => {
    const { data } = await apiClient.get("/super-admin/welcome-message");
    return unwrapPayload<WelcomeMessageSettings>(data);
  },
  updateWelcomeMessage: async (payload: Partial<WelcomeMessageSettings>) => {
    const { data } = await apiClient.put("/super-admin/welcome-message", payload);
    return data as { success: boolean; settings: WelcomeMessageSettings };
  },
  listBroadcasts: async (page = 1, limit = 20) => {
    const { data } = await apiClient.get("/super-admin/broadcasts", {
      params: { page, limit },
    });
    return data;
  },

  getParentEcosystemOverview: async (
    params: { search?: string; schoolId?: string } = {},
  ) => {
    const { data } = await apiClient.get(
      "/super-admin/parent-ecosystem/overview",
      { params },
    );
    return data;
  },

  moderateSchoolAd: async (
    id: string,
    payload: {
      status: "ACTIVE" | "PAUSED" | "REJECTED" | "PENDING_REVIEW";
      rejectionReason?: string;
    },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/school-ads/${id}/status`,
      payload,
    );
    return data;
  },
};

export const settingsApi = {
  getPlatform: async () => {
    const { data } = await apiClient.get<PlatformSettingsResponse>(
      "/super-admin/settings/platform",
    );
    return data;
  },

  updatePlatform: async (payload: Record<string, any>) => {
    const { data } = await apiClient.patch<PlatformSettingsResponse>(
      "/super-admin/settings/platform",
      payload,
    );
    return data;
  },

  listOperators: async () => {
    const { data } = await apiClient.get<{
      success: boolean;
      operators: SuperAdminOperatorRow[];
    }>("/super-admin/settings/operators");
    return data;
  },

  inviteOperator: async (payload: {
    fullName: string;
    email: string;
    password?: string;
    permissionTier?: "ROOT" | "OPERATIONS" | "FINANCE" | "CONTENT";
  }) => {
    const { data } = await apiClient.post("/super-admin/settings/operators", payload);
    return data;
  },

  updateOperator: async (
    id: string,
    payload: {
      isSuperAdminActive?: boolean;
      superAdminPermissionTier?: string;
      resetPassword?: boolean;
    },
  ) => {
    const { data } = await apiClient.patch(
      `/super-admin/settings/operators/${id}`,
      payload,
    );
    return data;
  },
};

export interface AnnouncementAudiencePayload {
  targetScope: string;
  targetSchoolIds?: string[];
  targetRoles?: string[];
  newWithinDays?: number | null;
}

export interface AnnouncementPayload extends AnnouncementAudiencePayload {
  subject: string;
  body: string;
  priority?: "NORMAL" | "IMPORTANT" | "URGENT";
  channels: string[];
  /** Screen opened when tapped (server allowlist key). Omit for the default. */
  openTarget?: string;
}

export interface WelcomeMessageSettings {
  enabled: boolean;
  title: string;
  body: string;
  audience: "INDEPENDENT" | "ALL";
  channels: string[];
  openTarget: string;
}
