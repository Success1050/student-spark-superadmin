"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  analyticsApi,
  commerceApi,
  commsApi,
  creditsApi,
  institutionsApi,
  jobsApi,
  premiumStudyApi,
  settingsApi,
  subscriptionsApi,
} from "@/lib/api/super-admin.api";
import type {
  AnalyticsRange,
  InstitutionBillingCycle,
} from "@/lib/types/super-admin";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export const saKeys = {
  dashboard: (range: AnalyticsRange) => ["sa", "dashboard", range] as const,
  schoolUsersGrowth: (schoolId: string, range: AnalyticsRange) =>
    ["sa", "analytics", "users-growth", schoolId, range] as const,
  institutions: (params: Record<string, any>) =>
    ["sa", "institutions", params] as const,
  institutionDetail: (id: string) => ["sa", "institution", id] as const,
  users: (params: Record<string, any>) => ["sa", "users", params] as const,
  userDetail: (id: string) => ["sa", "user", id] as const,
  moduleCatalog: () => ["sa", "subscriptions", "catalog"] as const,
  tiers: (cat?: string) => ["sa", "subscriptions", "tiers", cat || "ALL"] as const,
  subHistory: (params: Record<string, any>) =>
    ["sa", "subscriptions", "history", params] as const,
  subExpiring: (days: number) => ["sa", "subscriptions", "expiring", days] as const,
  enforcement: () => ["sa", "subscriptions", "enforcement"] as const,
  independentCatalog: () => ["sa", "subscriptions", "ind-catalog"] as const,
  independentPlans: () => ["sa", "subscriptions", "ind-plans"] as const,
  tierQuote: (tierId: string, params: Record<string, unknown>) =>
    ["sa", "subscriptions", "quote", tierId, params] as const,
  creditSettings: () => ["sa", "credits", "settings"] as const,
  creditSummary: (days: number) => ["sa", "credits", "summary", days] as const,
  premiumStudyRules: () => ["sa", "premium-study", "rules"] as const,
  revenue: (range: AnalyticsRange) => ["sa", "commerce", "revenue", range] as const,
  withdrawals: (params: Record<string, any>) =>
    ["sa", "commerce", "withdrawals", params] as const,
  marketplace: (params: Record<string, any>) =>
    ["sa", "commerce", "marketplace", params] as const,
  bookAiRuns: () => ["sa", "commerce", "book-ai-runs"] as const,
  auditLogs: (params: Record<string, any>) =>
    ["sa", "commerce", "audit-logs", params] as const,
  olympiads: () => ["sa", "commerce", "olympiads"] as const,
  welfare: (params: Record<string, any>) =>
    ["sa", "commerce", "welfare", params] as const,
  health: () => ["sa", "commerce", "health"] as const,
  opportunities: (params: Record<string, any>) =>
    ["sa", "comms", "opportunities", params] as const,
  oppRuns: () => ["sa", "comms", "runs"] as const,
  broadcasts: (page: number) => ["sa", "comms", "broadcasts", page] as const,
  settings: () => ["sa", "settings", "platform"] as const,
  operators: () => ["sa", "settings", "operators"] as const,
  jobs: () => ["sa", "jobs"] as const,
};

/**
 * Background tasks for the header indicator. Polls every 4 s while something is
 * running, every 60 s otherwise, and on window focus.
 */
export function useAdminJobs(enabled = true) {
  return useQuery({
    queryKey: saKeys.jobs(),
    queryFn: () => jobsApi.listAdminJobs(),
    refetchInterval: (query) => ((query.state.data?.running ?? 0) > 0 ? 4_000 : 60_000),
    refetchOnWindowFocus: true,
    enabled,
  });
}

export function useDashboardAnalytics(
  range: AnalyticsRange,
  options?: { staleTime?: number; refetchOnWindowFocus?: boolean },
) {
  return useQuery({
    queryKey: saKeys.dashboard(range),
    queryFn: () => analyticsApi.getDashboard(range),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    ...options,
  });
}

export function useSchoolUsersGrowth(
  schoolId: string | null,
  range: AnalyticsRange,
) {
  return useQuery({
    queryKey: saKeys.schoolUsersGrowth(schoolId || "", range),
    queryFn: () => analyticsApi.getUsersGrowthForSchool(schoolId!, range),
    enabled: Boolean(schoolId),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useInstitutionsList(params: Record<string, any>, enabled = true) {
  return useQuery({
    queryKey: saKeys.institutions(params),
    queryFn: () => institutionsApi.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useInstitutionDetails(id: string | null) {
  return useQuery({
    queryKey: saKeys.institutionDetail(id || ""),
    queryFn: () => institutionsApi.getDetails(id!),
    enabled: Boolean(id),
  });
}

export function useGlobalUsersList(params: Record<string, any>, enabled = true) {
  return useQuery({
    queryKey: saKeys.users(params),
    queryFn: () => institutionsApi.listUsers(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useUserFullDetails(id: string | null) {
  return useQuery({
    queryKey: saKeys.userDetail(id || ""),
    queryFn: () => institutionsApi.getUserDetails(id!),
    enabled: Boolean(id),
  });
}

export function useModuleCatalog() {
  return useQuery({
    queryKey: saKeys.moduleCatalog(),
    queryFn: () => subscriptionsApi.getCatalog(),
    staleTime: 5 * 60_000,
  });
}

export function useSubscriptionTiers(institutionCategory?: string) {
  return useQuery({
    queryKey: saKeys.tiers(institutionCategory),
    queryFn: () => subscriptionsApi.listTiers(institutionCategory),
    staleTime: STATIC_STALE_MS,
  });
}

export function useSubscriptionHistory(params: Record<string, any>, enabled = true) {
  return useQuery({
    queryKey: saKeys.subHistory(params),
    queryFn: () => subscriptionsApi.getHistory(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useExpiringSubscriptions(daysAhead = 14, enabled = true) {
  return useQuery({
    queryKey: saKeys.subExpiring(daysAhead),
    queryFn: () => subscriptionsApi.getExpiring(daysAhead),
    enabled,
  });
}

export function useBillingEnforcement(enabled = true) {
  return useQuery({
    queryKey: saKeys.enforcement(),
    queryFn: () => subscriptionsApi.getEnforcement(),
    staleTime: 30_000,
    enabled,
  });
}

export function useIndependentFeatureCatalog(enabled = true) {
  return useQuery({
    queryKey: saKeys.independentCatalog(),
    queryFn: () => subscriptionsApi.getIndependentCatalog(),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useIndependentPlans(enabled = true) {
  return useQuery({
    queryKey: saKeys.independentPlans(),
    queryFn: () => subscriptionsApi.listIndependentPlans(),
    enabled,
  });
}

/** Live price quote for a tier (and optionally a specific school). */
export function useTierQuote(
  tierId: string | undefined,
  params: {
    schoolId?: string;
    terms?: number;
    billingCycle?: InstitutionBillingCycle;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: saKeys.tierQuote(tierId || "", params),
    queryFn: () => subscriptionsApi.quoteTier(tierId as string, params),
    enabled: enabled && Boolean(tierId),
    staleTime: 30_000,
  });
}

export function useCreditSettings(enabled = true) {
  return useQuery({
    queryKey: saKeys.creditSettings(),
    queryFn: () => creditsApi.getSettings(),
    enabled,
  });
}

export function useCreditSummary(days = 30, enabled = true) {
  return useQuery({
    queryKey: saKeys.creditSummary(days),
    queryFn: () => creditsApi.getSummary(days),
    enabled,
  });
}

export function usePremiumStudyRules(enabled = true) {
  return useQuery({
    queryKey: saKeys.premiumStudyRules(),
    queryFn: () => premiumStudyApi.getRules(),
    enabled,
  });
}

export function usePlatformSettings(enabled = true) {
  return useQuery({
    queryKey: saKeys.settings(),
    queryFn: () => settingsApi.getPlatform(),
    staleTime: 60_000,
    enabled,
  });
}

export function useOpportunitiesList(params: Record<string, any>, enabled = true) {
  return useQuery({
    queryKey: saKeys.opportunities(params),
    queryFn: () => commsApi.listOpportunities(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMarketplaceAdminList(params: Record<string, any>, enabled = true) {
  return useQuery({
    queryKey: saKeys.marketplace(params),
    queryFn: () => commerceApi.listMarketplaceItems(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}
