"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { del as idbDel } from "idb-keyval";
import { QUERY_CACHE_IDB_KEY } from "@/lib/constants/query";

export type AppUserRole =
  | "STUDENT"
  | "TEACHER"
  | "SCHOOL_ADMIN"
  | "SCHOOL_FINANCE"
  | "PARENT"
  | "SUPER_ADMIN";

export interface WebAuthUser {
  id: string;
  email: string;
  fullName?: string;
  full_name?: string;
  role: AppUserRole | string;
  avatarUrl?: string | null;
  schoolId?: string | null;
  schoolName?: string | null;
  schoolCode?: string | null;
  institutionType?: string | null;
  plan?: string;
  referralCode?: string;
  isCourseRep?: boolean;
  academicContinuityMode?: string;
  strikeNoticeTitle?: string | null;
  strikeNoticeBody?: string | null;
  mustChangePassword?: boolean;
  /** False for Google-only accounts (no password to confirm with). */
  hasPassword?: boolean;
  /** School admins added with limits can only use some areas (see lib/auth/admin-access). */
  isRestrictedAdmin?: boolean;
  adminPermissions?: string[];
}

export interface SchoolEntitlementDetail {
  schoolId?: string;
  schoolName?: string;
  institutionType?: string;
  isTertiary?: boolean;
  isSuspended?: boolean;
  suspensionReason?: string | null;
  tierCode?: string;
  tierName?: string;
  isFreeTier?: boolean;
  billingCycle?: string | null;
  subscriptionStart?: string | null;
  subscriptionEnd?: string | null;
  isPlanExpired?: boolean;
  billingEnforced?: boolean;
  launchFreeMode?: boolean;
  customFreeModules?: string[];
  customFreeModulesExpiresAt?: string | null;
  enabledModules?: string[];
  lockedModules?: string[];
}

export interface IndependentEntitlementDetail {
  userId?: string;
  planCode?: string;
  planName?: string;
  isFreeTier?: boolean;
  billingCycle?: string | null;
  subscriptionStart?: string | null;
  subscriptionEnd?: string | null;
  isPlanExpired?: boolean;
  billingEnforced?: boolean;
  launchFreeMode?: boolean;
  customFreeFeatures?: string[];
  customFreeFeaturesExpiresAt?: string | null;
  enabledModules?: string[];
  lockedModules?: string[];
  dailyLimits?: {
    noteUpload?: number;
    studyPlan?: number;
    quizGenerate?: number;
    pqGenerate?: number;
    aiTutor?: number;
  };
}

export interface WebEntitlementsSnapshot {
  isInstitutional?: boolean;
  accountSuspended?: boolean;
  accountSuspensionReason?: string | null;
  schoolSuspended?: boolean;
  billingEnforcement?: {
    enforceInstitutionSubscriptions?: boolean;
    enforceIndependentSubscriptions?: boolean;
  };
  entitlements?: SchoolEntitlementDetail | null;
  independentEntitlements?: IndependentEntitlementDetail | null;
  moduleCatalog?: Array<{ key: string; label?: string; description?: string; tertiaryOnly?: boolean; [k: string]: any }>;
  independentFeatureCatalog?: Array<{ key: string; label?: string; description?: string; [k: string]: any }>;

  // Normalized top-level convenience fields used across layout & role pages
  isTertiary?: boolean;
  schoolName?: string | null;
  schoolType?: string | null;
  tierCode?: string | null;
  tierName?: string | null;
  isFreeTier?: boolean;
  isPlanExpired?: boolean;
  billingEnforced?: boolean;
  launchFreeMode?: boolean;
  enabledModules?: string[];
  lockedModules?: string[];
  isSuspended?: boolean;
  suspensionReason?: string | null;
  plan?: string;
  sparkCredits?: number;
  /** School users: who unlocks each module (school plan, their own plan, or nobody). */
  moduleCoverage?: Record<string, "school" | "personal" | "none">;
  /** Features a school user's own plan can unlock (chats, e-library, games, AI tools, olympiads). */
  personalFeatures?: string[];
  personalCoverage?: Record<string, "school_or_personal" | "personal_only">;
  /** School users: modules the school's own plan includes (enabledModules adds the user's own plan). */
  schoolEnabledModules?: string[];
  /** School admins: limits of the signed-in admin (main admins are not restricted). */
  adminAccess?: { isRestrictedAdmin?: boolean; adminPermissions?: string[] } | null;
}

export function normalizeEntitlementsSnapshot(raw: any): WebEntitlementsSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const schoolSnap: SchoolEntitlementDetail | null = raw.entitlements ?? null;
  const indSnap: IndependentEntitlementDetail | null = raw.independentEntitlements ?? null;
  const isInst = Boolean(raw.isInstitutional ?? schoolSnap);
  const activeSnap = isInst ? schoolSnap : indSnap;

  const accountSuspended = Boolean(raw.accountSuspended);
  const schoolSuspended = Boolean(raw.schoolSuspended ?? schoolSnap?.isSuspended);
  const suspensionReason =
    raw.accountSuspensionReason ??
    raw.suspensionReason ??
    schoolSnap?.suspensionReason ??
    null;

  // School users: the server adds who unlocks each module (school plan or their own plan).
  const coverageSnap = schoolSnap as
    | (SchoolEntitlementDetail & Pick<WebEntitlementsSnapshot, "moduleCoverage" | "personalFeatures" | "personalCoverage" | "schoolEnabledModules">)
    | null;

  return {
    ...raw,
    isInstitutional: isInst,
    accountSuspended,
    schoolSuspended,
    isSuspended: Boolean(raw.isSuspended || accountSuspended || schoolSuspended),
    suspensionReason,
    isTertiary: Boolean(raw.isTertiary ?? schoolSnap?.isTertiary),
    schoolName: raw.schoolName ?? schoolSnap?.schoolName ?? null,
    schoolType: raw.schoolType ?? schoolSnap?.institutionType ?? null,
    tierCode: raw.tierCode ?? schoolSnap?.tierCode ?? indSnap?.planCode ?? null,
    tierName: raw.tierName ?? schoolSnap?.tierName ?? indSnap?.planName ?? null,
    plan: raw.plan ?? indSnap?.planCode ?? schoolSnap?.tierCode ?? undefined,
    isFreeTier: Boolean(raw.isFreeTier ?? activeSnap?.isFreeTier),
    isPlanExpired: Boolean(raw.isPlanExpired ?? activeSnap?.isPlanExpired),
    billingEnforced: Boolean(
      raw.billingEnforced ??
        activeSnap?.billingEnforced ??
        (isInst
          ? raw.billingEnforcement?.enforceInstitutionSubscriptions
          : raw.billingEnforcement?.enforceIndependentSubscriptions),
    ),
    launchFreeMode: Boolean(
      raw.launchFreeMode ??
        activeSnap?.launchFreeMode ??
        !(isInst
          ? raw.billingEnforcement?.enforceInstitutionSubscriptions
          : raw.billingEnforcement?.enforceIndependentSubscriptions),
    ),
    enabledModules: Array.isArray(raw.enabledModules)
      ? raw.enabledModules
      : Array.isArray(activeSnap?.enabledModules)
        ? activeSnap!.enabledModules
        : [],
    lockedModules: Array.isArray(raw.lockedModules)
      ? raw.lockedModules
      : Array.isArray(activeSnap?.lockedModules)
        ? activeSnap!.lockedModules
        : [],
    moduleCoverage: raw.moduleCoverage ?? (isInst ? coverageSnap?.moduleCoverage : undefined),
    personalFeatures: raw.personalFeatures ?? (isInst ? coverageSnap?.personalFeatures : undefined),
    personalCoverage: raw.personalCoverage ?? (isInst ? coverageSnap?.personalCoverage : undefined),
    schoolEnabledModules: raw.schoolEnabledModules ?? (isInst ? coverageSnap?.schoolEnabledModules : undefined),
  };
}

interface WebAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: WebAuthUser | null;
  activeSchoolId: string | null;
  entitlements: WebEntitlementsSnapshot | null;
  hydrated: boolean;
  darkMode: boolean;
  onboardingSeen: boolean;
  setSession: (
    accessToken: string,
    refreshToken: string | null,
    user: WebAuthUser,
  ) => void;
  updateUser: (partial: Partial<WebAuthUser>) => void;
  setEntitlements: (entitlements: WebEntitlementsSnapshot | null) => void;
  setActiveSchoolId: (schoolId: string | null) => void;
  setOnboardingSeen: (seen: boolean) => void;
  toggleDarkMode: () => void;
  setHydrated: (value: boolean) => void;
  logout: () => void;
}

export const useWebAuthStore = create<WebAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      activeSchoolId: null,
      entitlements: null,
      hydrated: false,
      darkMode: false,
      onboardingSeen: false,

      setSession: (accessToken, refreshToken, user) =>
        set({
          accessToken,
          refreshToken,
          user,
          activeSchoolId: user.schoolId ?? null,
        }),

      updateUser: (partial) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...partial } : null,
        })),

      setEntitlements: (entitlements) =>
        set({ entitlements: normalizeEntitlementsSnapshot(entitlements) }),
      setActiveSchoolId: (activeSchoolId) => set({ activeSchoolId }),
      setOnboardingSeen: (onboardingSeen) => set({ onboardingSeen }),
      toggleDarkMode: () => set((state) => ({ darkMode: !state.darkMode })),
      setHydrated: (hydrated) => set({ hydrated }),

      logout: () => {
        // Drop the persisted React Query cache so the next user never sees this one's data.
        if (typeof window !== "undefined") void idbDel(QUERY_CACHE_IDB_KEY).catch(() => undefined);
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          activeSchoolId: null,
          entitlements: null,
        });
      },
    }),
    {
      name: "studentspark_web_auth",
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        activeSchoolId: state.activeSchoolId,
        darkMode: state.darkMode,
        onboardingSeen: state.onboardingSeen,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
