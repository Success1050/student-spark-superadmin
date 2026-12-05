"use client";

export type EnforcementModalKind = "SUSPENDED" | "MODULE_LOCKED" | "CREDIT_PROMPT" | "SEAT_LIMIT";

export interface EnforcementEventDetail {
  kind: EnforcementModalKind;
  code?: string;
  title?: string;
  message?: string;
  suspensionKind?: "SCHOOL" | "ACCOUNT";
  suspensionReason?: string | null;
  moduleKey?: string;
  requiredModules?: string[];
  isPlanExpired?: boolean;
  isIndependent?: boolean;
  tierName?: string | null;
  planName?: string | null;
  seatKind?: "students" | "staff";
  used?: number;
  limit?: number;
  left?: number | null;
  action?: string;
  usedToday?: number;
  creditCost?: number;
  creditBalance?: number;
  canBuyCredits?: boolean;
  autoUseCredits?: boolean;
}

const EVENT_NAME = "studentspark:enforcement";

export function emitEnforcementEvent(detail: EnforcementEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<EnforcementEventDetail>(EVENT_NAME, { detail }));
}

export function dispatchHttp403Enforcement(
  code?: string,
  payload?: any,
  fallbackMessage?: string,
): boolean {
  const errObj = payload?.error && typeof payload.error === "object" ? payload.error : {};
  const resolvedCode = String(code || payload?.code || errObj?.code || "").toUpperCase();
  const limitReached = Boolean(payload?.limitReached || errObj?.limitReached);
  const message =
    (typeof payload?.message === "string" && payload.message) ||
    (typeof errObj?.message === "string" && errObj.message) ||
    fallbackMessage ||
    "";

  if (resolvedCode === "SCHOOL_SUSPENDED" || resolvedCode === "ACCOUNT_SUSPENDED") {
    emitEnforcementEvent({
      kind: "SUSPENDED",
      code: resolvedCode,
      suspensionKind: resolvedCode === "ACCOUNT_SUSPENDED" ? "ACCOUNT" : "SCHOOL",
      suspensionReason:
        payload?.suspensionReason ?? errObj?.suspensionReason ?? payload?.reason ?? errObj?.reason ?? null,
      message,
    });
    return true;
  }

  if (resolvedCode === "MODULE_LOCKED") {
    const reqMods: string[] = Array.isArray(payload?.requiredModules ?? errObj?.requiredModules)
      ? (payload?.requiredModules ?? errObj?.requiredModules)
      : [];
    emitEnforcementEvent({
      kind: "MODULE_LOCKED",
      code: resolvedCode,
      moduleKey: reqMods[0],
      requiredModules: reqMods,
      isPlanExpired: Boolean(payload?.isPlanExpired ?? errObj?.isPlanExpired),
      // Personal features a school user can unlock with their own plan get the "upgrade plan" sheet.
      isIndependent: Boolean(
        (payload?.isIndependent ?? errObj?.isIndependent) ||
          (payload?.canSubscribePersonally ?? errObj?.canSubscribePersonally),
      ),
      tierName: payload?.tierName ?? errObj?.tierName ?? payload?.planName ?? null,
      creditCost:
        Number(payload?.creditCost ?? errObj?.creditCost ?? 0) || undefined,
      creditBalance:
        payload?.creditBalance !== undefined || errObj?.creditBalance !== undefined
          ? Number(payload?.creditBalance ?? errObj?.creditBalance ?? 0)
          : undefined,
      canBuyCredits:
        payload?.canBuyCredits !== undefined
          ? Boolean(payload.canBuyCredits)
          : errObj?.canBuyCredits !== undefined
            ? Boolean(errObj.canBuyCredits)
            : undefined,
      autoUseCredits:
        payload?.autoUseCredits !== undefined
          ? Boolean(payload.autoUseCredits)
          : errObj?.autoUseCredits !== undefined
            ? Boolean(errObj.autoUseCredits)
            : undefined,
      message,
    });
    return true;
  }

  if (resolvedCode === "SEAT_LIMIT_REACHED") {
    emitEnforcementEvent({
      kind: "SEAT_LIMIT",
      code: resolvedCode,
      title: "Plan Seat Limit Reached",
      message,
      seatKind: payload?.kind ?? errObj?.kind,
      used: Number(payload?.used ?? errObj?.used ?? 0),
      limit: Number(payload?.limit ?? errObj?.limit ?? 0) || undefined,
      left: payload?.left ?? errObj?.left ?? null,
      planName: payload?.planName ?? errObj?.planName ?? null,
    });
    return true;
  }

  if (
    resolvedCode === "DAILY_LIMIT_REACHED" ||
    resolvedCode === "PREMIUM_STUDY_LIMIT" ||
    resolvedCode === "GAME_LOCKED" ||
    resolvedCode === "SUBSCRIPTION_REQUIRED" ||
    limitReached
  ) {
    emitEnforcementEvent({
      kind: "CREDIT_PROMPT",
      code: resolvedCode || "DAILY_LIMIT_REACHED",
      title:
        resolvedCode === "GAME_LOCKED"
          ? "Arcade Access Locked"
          : resolvedCode === "SUBSCRIPTION_REQUIRED"
            ? "Subscription Required"
            : "Daily Limit Reached",
      message,
      action: payload?.action ?? errObj?.action,
      limit: Number(payload?.limit ?? errObj?.limit ?? 0) || undefined,
      usedToday: Number(payload?.usedToday ?? errObj?.usedToday ?? 0) || undefined,
      creditCost: Number(payload?.creditCost ?? errObj?.creditCost ?? 0) || undefined,
      creditBalance:
        payload?.creditBalance !== undefined || errObj?.creditBalance !== undefined
          ? Number(payload?.creditBalance ?? errObj?.creditBalance ?? 0)
          : undefined,
      canBuyCredits:
        payload?.canBuyCredits !== undefined
          ? Boolean(payload.canBuyCredits)
          : errObj?.canBuyCredits !== undefined
            ? Boolean(errObj.canBuyCredits)
            : true,
      autoUseCredits: Boolean(payload?.autoUseCredits ?? errObj?.autoUseCredits),
      isIndependent:
        payload?.isIndependent !== undefined ? Boolean(payload.isIndependent) : undefined,
    });
    return true;
  }

  return false;
}

export function onEnforcementEvent(
  handler: (detail: EnforcementEventDetail) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const ce = ev as CustomEvent<EnforcementEventDetail>;
    if (ce?.detail) handler(ce.detail);
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

export function isHandledLimitError(err: unknown): boolean {
  const e = err as { code?: string; limitReached?: boolean } | null;
  if (!e) return false;
  return Boolean(
    e.limitReached ||
      e.code === "SEAT_LIMIT_REACHED" ||
      e.code === "DAILY_LIMIT_REACHED" ||
      e.code === "PREMIUM_STUDY_LIMIT" ||
      e.code === "GAME_LOCKED" ||
      e.code === "MODULE_LOCKED" ||
      e.code === "SUBSCRIPTION_REQUIRED",
  );
}
