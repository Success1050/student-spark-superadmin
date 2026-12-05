"use client";

import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWebAuthStore } from "@/store/web-auth.store";
import { emitEnforcementEvent } from "@/lib/api/enforcement-events";
import {
  arcadeApi,
  learningApi,
  walletAndPlansApi,
  type PremiumStudyFeature,
} from "@/lib/api/student-social-campus.api";

export function useModuleGate() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);

  const isInstitutional = Boolean(
    entitlements?.isInstitutional ?? user?.schoolId,
  );
  const billingEnforced = Boolean(entitlements?.billingEnforced);
  const launchFreeMode =
    entitlements?.launchFreeMode !== undefined
      ? Boolean(entitlements.launchFreeMode)
      : !billingEnforced;

  const enabledSet = useMemo(
    () => new Set(entitlements?.enabledModules || []),
    [entitlements?.enabledModules],
  );
  const lockedSet = useMemo(
    () => new Set(entitlements?.lockedModules || []),
    [entitlements?.lockedModules],
  );

  const isModuleLocked = useCallback(
    (moduleKey?: string | null): boolean => {
      if (!moduleKey) return false;
      if (!entitlements) return false;
      // Server-resolved for school users: school plan OR (personal features) their own plan.
      const coverage = isInstitutional ? entitlements.moduleCoverage?.[moduleKey] : undefined;
      if (coverage) return coverage === "none";
      if (!billingEnforced || launchFreeMode) return false;
      if (lockedSet.has(moduleKey)) return true;
      if (enabledSet.size > 0) return !enabledSet.has(moduleKey);
      return false;
    },
    [entitlements, isInstitutional, billingEnforced, launchFreeMode, lockedSet, enabledSet],
  );

  /** School user + a feature their own plan can unlock (shown as "Pro", not "Locked"). */
  const isPersonalFeature = useCallback(
    (moduleKey?: string | null): boolean =>
      Boolean(isInstitutional && moduleKey && entitlements?.personalFeatures?.includes(moduleKey)),
    [isInstitutional, entitlements?.personalFeatures],
  );

  const guardModule = useCallback(
    (moduleKey?: string | null, label?: string): boolean => {
      if (!moduleKey || !isModuleLocked(moduleKey)) return true;
      if (isPersonalFeature(moduleKey)) {
        const personalOnly = entitlements?.personalCoverage?.[moduleKey] === "personal_only";
        const name = label || "This feature";
        emitEnforcementEvent({
          kind: "MODULE_LOCKED",
          code: "MODULE_LOCKED",
          moduleKey,
          requiredModules: [moduleKey],
          isPlanExpired: false,
          isIndependent: true,
          tierName: entitlements?.tierName ?? null,
          message: personalOnly
            ? `${name} comes with a personal plan. Upgrade your own plan to unlock it.`
            : `${name} isn't in your school's plan (${entitlements?.tierName ?? "current plan"}). Unlock it with your own plan, or ask your school to add it.`,
        });
        return false;
      }
      emitEnforcementEvent({
        kind: "MODULE_LOCKED",
        code: "MODULE_LOCKED",
        moduleKey,
        requiredModules: [moduleKey],
        isPlanExpired: Boolean(entitlements?.isPlanExpired),
        isIndependent: !isInstitutional,
        tierName: entitlements?.tierName ?? null,
        message: label
          ? `${label} requires an active ${isInstitutional ? "school subscription tier" : "plan"} covering this module.`
          : undefined,
      });
      return false;
    },
    [isModuleLocked, isPersonalFeature, entitlements?.isPlanExpired, entitlements?.tierName, entitlements?.personalCoverage, isInstitutional],
  );

  return {
    entitlements,
    isInstitutional,
    billingEnforced,
    launchFreeMode,
    isModuleLocked,
    isPersonalFeature,
    guardModule,
  };
}

export function useCreditWallet(enabled = true) {
  const user = useWebAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["web", "credits", "wallet"],
    queryFn: () => walletAndPlansApi.creditsWallet(),
    enabled: Boolean(enabled && user?.id),
    staleTime: 15_000,
  });

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["web", "credits"] });
    void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] });
    void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"] });
  }, [queryClient]);

  return {
    wallet: query.data,
    isLoading: query.isLoading,
    refetch: query.refetch,
    invalidate,
  };
}

export function usePremiumStudyAccess(enabled = true) {
  const user = useWebAuthStore((s) => s.user);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["web", "learning", "access"],
    queryFn: () => learningApi.access(),
    enabled: Boolean(enabled && user?.id),
    staleTime: 30_000,
  });

  const featuresMap = useMemo(() => {
    const map: Record<string, any> = {};
    for (const f of data?.features || []) {
      if (f?.key) map[f.key] = f;
    }
    return map;
  }, [data?.features]);

  const badgeTextFor = useCallback(
    (key: PremiumStudyFeature): string | null => {
      if (!data || data.unlimited) return null;
      const feat = featuresMap[key];
      if (!feat) return null;
      if (feat.dailyLimit === null) return null;
      if ((feat.leftToday ?? 0) > 0) {
        return `${feat.leftToday}/${feat.dailyLimit} free today`;
      }
      if (data.creditsEnabled && feat.creditCost > 0) {
        return `✨ ${feat.creditCost} credit${feat.creditCost === 1 ? "" : "s"}`;
      }
      return "Personal plan";
    },
    [data, featuresMap],
  );

  const openLimitPrompt = useCallback(
    (key: PremiumStudyFeature, customMessage?: string) => {
      const feat = featuresMap[key];
      emitEnforcementEvent({
        kind: "CREDIT_PROMPT",
        code: "PREMIUM_STUDY_LIMIT",
        title: `${feat?.label || "Premium Study Feature"} Limit Reached`,
        message:
          customMessage ||
          `You've used today's free ${feat?.label || "feature"} allowance. Use Spark Credits or upgrade to Premium/Pro Scholar for more access.`,
        action: key,
        limit: feat?.dailyLimit ?? undefined,
        usedToday: feat?.usedToday ?? undefined,
        creditCost: feat?.creditCost ?? undefined,
        creditBalance: data?.creditBalance,
        autoUseCredits: data?.autoUseCredits,
        canBuyCredits: data?.creditsEnabled !== false,
        isIndependent: true,
      });
    },
    [featuresMap, data],
  );

  return {
    access: data,
    isLoading,
    refetch,
    featuresMap,
    badgeTextFor,
    openLimitPrompt,
  };
}

export function useGameAccess(enabled = true) {
  const user = useWebAuthStore((s) => s.user);

  const {
    data: accessList = [],
    isLoading: loadingAccess,
    refetch: refetchAccess,
  } = useQuery({
    queryKey: ["web", "games", "access"],
    queryFn: () => arcadeApi.access(),
    enabled: Boolean(enabled && user?.id),
    staleTime: 20_000,
  });

  const {
    data: groupPolicy,
    isLoading: loadingPolicy,
    refetch: refetchPolicy,
  } = useQuery({
    queryKey: ["web", "games", "group-policy"],
    queryFn: () => arcadeApi.groupPolicy(),
    enabled: Boolean(enabled && user?.id),
    staleTime: 20_000,
  });

  const accessByKey = useMemo(() => {
    const map: Record<string, any> = {};
    for (const item of Array.isArray(accessList) ? accessList : []) {
      if (item?.key) map[item.key] = item;
    }
    return map;
  }, [accessList]);

  const guardGamePlay = useCallback(
    (gameKey: string): boolean => {
      const state = accessByKey[gameKey];
      if (!state) return true;
      if (state.enabled === false) {
        emitEnforcementEvent({
          kind: "CREDIT_PROMPT",
          code: "GAME_DISABLED",
          title: `${state.label || "Game"} Disabled`,
          message: state.reason || `${state.label || "This game"} is temporarily disabled by platform administration.`,
          canBuyCredits: false,
        });
        return false;
      }
      if (!state.canPlay && !state.payWithCredits) {
        emitEnforcementEvent({
          kind: "CREDIT_PROMPT",
          code: "GAME_LOCKED",
          title: `${state.label || "Game"} Requires Plan or Credits`,
          message:
            state.reason ||
            `Your daily free plays for ${state.label || "this game"} are used up. Top up Spark Credits or upgrade to unlock.`,
          action: "game_play",
          limit: state.freeDailyPlays,
          usedToday: state.playsToday,
          creditCost: state.creditCost ?? 1,
          creditBalance: state.creditBalance ?? 0,
          canBuyCredits: true,
        });
        return false;
      }
      return true;
    },
    [accessByKey],
  );

  return {
    accessList: Array.isArray(accessList) ? accessList : [],
    accessByKey,
    groupPolicy,
    isLoading: loadingAccess || loadingPolicy,
    refetchAccess,
    refetchPolicy,
    guardGamePlay,
  };
}
