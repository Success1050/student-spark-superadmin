import { webApiClient } from "./web-client";

/** Super-admin access rules (plan / credits / free uses per day) for gated features. */
export type GatedFeature = "publish_public" | "publish_campus" | "publish_class" | "opportunity_apply" | "partner_invite";
export type GateMode = "open" | "plan" | "credits" | "plan_or_credits";

export interface GateStatus {
  feature: GatedFeature;
  label: string;
  audience: "independent" | "institution";
  mode: GateMode;
  allowed: boolean;
  via: "open" | "free" | "plan" | "credits" | "unlocked" | "blocked";
  freeDaily: number;
  usedToday: number;
  freeLeft: number;
  creditCost: number;
  creditBalance: number;
  hasPlan: boolean;
  minPlan: "premium" | "pro";
  message?: string;
}

export const featureGatesApi = {
  status: async (features: GatedFeature[]) => {
    const res = await webApiClient.get<{ gates: Record<string, GateStatus> }>(
      `/credits/gates?features=${encodeURIComponent(features.join(","))}`,
    );
    return (res?.gates || {}) as Partial<Record<GatedFeature, GateStatus>>;
  },
};

/** Short line under a button, e.g. "2 free today", "1 credit each", "Premium plan". Empty when nothing to say. */
export function gateHint(g?: GateStatus | null, unit = "use"): string {
  if (!g || g.mode === "open" || g.via === "open") return "";
  if (g.via === "plan" || g.via === "unlocked") return "";
  const plan = g.minPlan === "pro" ? "Pro" : "Premium";
  if (g.freeLeft > 0) return `${g.freeLeft} free ${unit}${g.freeLeft === 1 ? "" : "s"} left today`;
  if (g.mode === "plan") return `Needs the ${plan} plan`;
  const credits = `${g.creditCost} credit${g.creditCost === 1 ? "" : "s"}`;
  return g.mode === "credits" ? `${credits} each` : `${credits} each, or unlimited on ${plan}`;
}
