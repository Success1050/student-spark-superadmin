"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Cropper, { type Area } from "react-easy-crop";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  Camera,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  Moon,
  Send,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { webAuthApi } from "@/lib/api/web-auth.api";
import { walletAndPlansApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError, webApiClient } from "@/lib/api/web-client";
import { launchPaystackCheckout } from "@/lib/utils/paystack-web";
import { IosInstallGuideModal } from "@/components/pwa/PwaSupport";
import { DeleteAccountDialog } from "@/components/account/DeleteAccountDialog";
import { formatDate } from "@/lib/utils/format";
import { useModuleGate } from "@/hooks/useEntitlements";
import { STATIC_STALE_MS } from "@/lib/constants/query";

async function cropImageToBlob(imageSrc: string, crop: Area): Promise<Blob> {
  const img = new Image();
  img.src = imageSrc;
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
  });
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(
    img,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    512,
    512,
  );
  return new Promise((res, rej) => {
    canvas.toBlob(
      (b) => (b ? res(b) : rej(new Error("Crop failed"))),
      "image/jpeg",
      0.9,
    );
  });
}

function StudentProfileContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, entitlements, darkMode, toggleDarkMode, updateUser, setEntitlements } =
    useWebAuthStore();
  const { launchFreeMode } = useModuleGate();
  const userId = user?.id || "";

  const urlTab = String(searchParams.get("tab") || "").toUpperCase();
  const [tab, setTab] = useState<"PLANS" | "CREDITS" | "REFERRALS" | "SETTINGS">(() =>
    urlTab === "CREDITS" || urlTab === "REFERRALS" || urlTab === "SETTINGS" ? urlTab : "PLANS",
  );
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    const next = String(searchParams.get("tab") || "").toUpperCase();
    if (next === "PLANS" || next === "CREDITS" || next === "REFERRALS" || next === "SETTINGS") {
      setTab(next);
    }
  }, [searchParams]);

  // Avatar cropper state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);

  // Delete account state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedArea(areaPixels);
  }, []);

  const { data: notifPrefs, isLoading: loadingNotifPrefs, refetch: refetchNotifPrefs } = useQuery({
    queryKey: ["web", "notifications", "prefs"],
    queryFn: () => webApiClient.get<any>("/notifications/preferences"),
    enabled: tab === "SETTINGS",
  });

  // Referral withdrawal form
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [resolvedName, setResolvedName] = useState("");
  const [withdrawNaira, setWithdrawNaira] = useState("");

  const { data: plans, isLoading: loadingPlans } = useQuery({
    queryKey: ["web", "plans"],
    queryFn: () => walletAndPlansApi.plans(),
    staleTime: STATIC_STALE_MS,
    enabled: tab === "PLANS",
  });

  const { data: coverage, isLoading: loadingCoverage, refetch: refetchCoverage } = useQuery({
    queryKey: ["web", "coverage"],
    queryFn: () => walletAndPlansApi.coverage(),
    enabled: tab === "PLANS",
  });

  const { data: wallet, isLoading: loadingWallet, refetch: refetchWallet } = useQuery({
    queryKey: ["web", "credits", "wallet"],
    queryFn: () => walletAndPlansApi.creditsWallet(),
    enabled: tab === "CREDITS",
  });

  const { data: referral, isLoading: loadingReferral, refetch: refetchReferral } = useQuery({
    queryKey: ["web", "referrals", "overview"],
    queryFn: () => walletAndPlansApi.referralOverview(),
    enabled: tab === "REFERRALS",
  });

  const { data: banks = [] } = useQuery({
    queryKey: ["web", "referrals", "banks"],
    queryFn: () => walletAndPlansApi.banks(),
    staleTime: STATIC_STALE_MS,
    enabled: tab === "REFERRALS",
  });

  useEffect(() => {
    if (referral?.savedBankDetails && !bankCode && !accountNumber) {
      if (referral.savedBankDetails.bankCode) setBankCode(referral.savedBankDetails.bankCode);
      if (referral.savedBankDetails.accountNumber) {
        setAccountNumber(referral.savedBankDetails.accountNumber);
      }
      if (referral.savedBankDetails.accountName) {
        setResolvedName(referral.savedBankDetails.accountName);
      }
    }
  }, [referral?.savedBankDetails, bankCode, accountNumber]);

  const handleSubscribePlan = async (planKey: "premium" | "pro") => {
    const planObj = plans?.[planKey];
    if (!planObj) return;
    const amountNaira =
      billingCycle === "monthly"
        ? planObj.price
        : planObj.yearlyPrice || planObj.price * 9;
    const reference = `${userId}-${Date.now()}`;
    try {
      await launchPaystackCheckout({
        email: user?.email,
        amountKobo: Math.round(Number(amountNaira) * 100),
        reference,
        // Lets the server activate the plan from Paystack's webhook if the tab closes before verifying.
        metadata: { purpose: "personal_plan", userId, planCode: planKey, billingCycle },
        onSuccess: async (ref) => {
          try {
            await walletAndPlansApi.verifyPlanPaystack({
              reference: ref,
              userId,
              planType: planKey,
              billingCycle,
            });
          } catch (err) {
            toast.error(
              `${extractWebApiError(err)} If you were charged, your plan will activate shortly. Reference: ${ref}`,
            );
            return;
          }
          updateUser({ plan: planKey });
          const nextSnap = await webAuthApi.getEntitlements().catch(() => null);
          if (nextSnap) setEntitlements(nextSnap);
          toast.success(`${planKey.toUpperCase()} plan activated!`);
          await refetchCoverage();
          void queryClient.invalidateQueries({ queryKey: ["web", "coverage"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "plans"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "credits"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "gates"] });
        },
        onCancel: () => toast.info("Subscription checkout cancelled."),
      });
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleBuyCredits = async (pack: any) => {
    const reference = `CRED-${userId}-${Date.now()}`;
    try {
      await launchPaystackCheckout({
        email: user?.email,
        amountKobo: pack.priceKobo || pack.priceNaira * 100,
        reference,
        metadata: { purpose: "spark_credits", userId, packId: pack.id },
        onSuccess: async (ref) => {
          try {
            await walletAndPlansApi.verifyCreditPurchase({
              reference: ref,
              packId: pack.id,
            });
          } catch (err) {
            toast.error(
              `${extractWebApiError(err)} If you were charged, your credits will be added shortly. Reference: ${ref}`,
            );
            return;
          }
          toast.success(`${pack.credits} Spark Credits added!`);
          await refetchWallet();
          void queryClient.invalidateQueries({ queryKey: ["web", "credits"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"] });
          void queryClient.invalidateQueries({ queryKey: ["web", "gates"] });
        },
      });
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const activePlanCode = String(
    entitlements?.independentEntitlements?.planCode || user?.plan || "free",
  ).toLowerCase();
  const indLimits = entitlements?.independentEntitlements?.dailyLimits;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Plans, Spark Credits &amp; Account
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user?.fullName} · {user?.email}
          </p>
        </div>

        <div data-tour="profile-tabs" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {[
            { id: "PLANS" as const, label: "Plans" },
            { id: "CREDITS" as const, label: "Spark Credits" },
            { id: "REFERRALS" as const, label: "Refer & Earn" },
            { id: "SETTINGS" as const, label: "Account & Theme" },
          ].map((t) => (
            <button
              key={t.id}
              data-tour={`profile-tab-${t.id.toLowerCase()}`}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "PLANS" && (
        <div className="space-y-5 text-xs">
          {(loadingPlans && !plans) || (loadingCoverage && !coverage) ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs text-slate-500 space-y-2.5">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-indigo-500" />
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Loading your plans and allowances...
              </p>
            </div>
          ) : (
          <>
          {/* Free Launch / Active Subscription Coverage Banner (1:1 with mobile Plans.tsx) */}
          {coverage && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                coverage.launchFree
                  ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : coverage.effective !== "NONE"
                    ? "border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10"
                    : "border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-indigo-600" />
                    <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {coverage.launchFree
                        ? "Free Launch Mode Active"
                        : `Coverage Status: ${coverage.effective}`}
                    </p>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{coverage.headline}</p>
                </div>
                {coverage.school?.canRequestRenewal && !coverage.launchFree && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await walletAndPlansApi.requestSchoolRenewal();
                      toast.info(res.message || "Renewal request sent to school admin.");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Request School Renewal
                  </button>
                )}
              </div>

              {(coverage.school || coverage.personal) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {coverage.school && (
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        School Plan: {coverage.school.tierName || "School Tier"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {coverage.school.planEnded
                          ? "Plan expired"
                          : coverage.school.expiresAt
                            ? `Active until ${formatDate(coverage.school.expiresAt)} (${coverage.school.daysLeft ?? 0} days left)`
                            : coverage.launchFree
                              ? "Free during launch period"
                              : "Active school coverage"}
                      </p>
                    </div>
                  )}
                  {coverage.personal && (
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-1">
                      <p className="font-bold text-slate-900 dark:text-white">
                        Personal Plan: {coverage.personal.planName || activePlanCode.toUpperCase()}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {coverage.personal.expiresAt
                          ? `Renews/Ends ${formatDate(coverage.personal.expiresAt)} (${coverage.personal.daysLeft ?? 0} days left)`
                          : coverage.launchFree
                            ? "Unlimited features unlocked during Free Launch"
                            : "Manage below to unlock higher daily AI & exam limits"}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Current Feature & Daily Quota Breakdown (matching mobile PlanFeaturesCard) */}
          {entitlements && (
            <div data-tour="plans-allowances" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-sm">Your Current Plan Allowances</p>
                <span className="rounded-full bg-indigo-500/15 px-3 py-0.5 font-bold text-indigo-600 dark:text-indigo-300">
                  {entitlements.launchFreeMode
                    ? "Unlimited (Free Launch)"
                    : entitlements.tierName || activePlanCode.toUpperCase()}
                </span>
              </div>
              {indLimits && !entitlements.isInstitutional && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { label: "Notes/day", val: indLimits.noteUpload },
                    { label: "Study Plans", val: indLimits.studyPlan },
                    { label: "Quizzes/day", val: indLimits.quizGenerate },
                    { label: "Past Qs/day", val: indLimits.pqGenerate },
                    { label: "AI Tutor/day", val: indLimits.aiTutor },
                  ].map((q) => (
                    <div
                      key={q.label}
                      className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 px-3 py-2 text-center"
                    >
                      <p className="text-[10px] text-slate-400">{q.label}</p>
                      <p className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                        {q.val === undefined || q.val < 0 ? "∞" : q.val}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {(() => {
                // School users: green = the school's plan, blue = open on their own plan, amber = locked.
                const all = [...(entitlements.enabledModules || []), ...(entitlements.lockedModules || [])];
                const coverage = entitlements.moduleCoverage || {};
                const own = entitlements.isInstitutional
                  ? entitlements.schoolEnabledModules ?? entitlements.enabledModules ?? []
                  : entitlements.enabledModules ?? [];
                const viaOwnPlan = (m: string) => entitlements.isInstitutional && coverage[m] === "personal";
                const enabled = all.filter((m) => own.includes(m));
                const personal = all.filter((m) => !own.includes(m) && viaOwnPlan(m));
                const locked = all.filter((m) => !own.includes(m) && !viaOwnPlan(m));
                if (all.length === 0) return null;
                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {enabled.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3" /> {m.replace(/_/g, " ")}
                        </span>
                      ))}
                      {locked.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300"
                        >
                          <Lock className="h-3 w-3" /> {m.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                    {personal.length > 0 && !entitlements.launchFreeMode && (
                      <p className="text-[11px] text-slate-500">
                        Not in your school&apos;s plan, but open on your own plan (with its daily limits):{" "}
                        <span className="font-bold text-indigo-600 dark:text-indigo-300">
                          {personal.map((m) => m.replace(/_/g, " ").toLowerCase()).join(", ")}
                        </span>
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <div className="flex items-center gap-2">
            {(["monthly", "yearly"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setBillingCycle(c)}
                className={`rounded-xl px-4 py-2 font-bold capitalize cursor-pointer ${
                  billingCycle === c
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 dark:border-slate-700"
                }`}
              >
                {c} Billing
              </button>
            ))}
          </div>

          <div data-tour="plans-grid" className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(["free", "premium", "pro"] as const).map((key) => {
              const p = plans?.[key];
              const price =
                key === "free"
                  ? 0
                  : billingCycle === "monthly"
                    ? p?.price ?? (key === "premium" ? 1500 : 3000)
                    : p?.yearlyPrice || (p?.price || 1500) * 9;
              const isCurrent = activePlanCode.includes(key);
              return (
                <div
                  key={key}
                  className={`rounded-3xl border p-5 shadow-xs flex flex-col justify-between gap-4 ${
                    isCurrent
                      ? "border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 font-bold uppercase text-indigo-600 dark:text-indigo-300">
                        {key}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          Current Plan
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-2xl font-extrabold">
                      ₦{Number(price).toLocaleString()}
                      <span className="text-xs font-normal text-slate-400">
                        /{billingCycle === "monthly" ? "mo" : "yr"}
                      </span>
                    </p>
                    <ul className="mt-3 space-y-1.5 text-slate-600 dark:text-slate-300">
                      {(p?.features || ["Core study & arcade access"]).map(
                        (f: string, idx: number) => (
                          <li key={idx} className="flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            {f}
                          </li>
                        ),
                      )}
                    </ul>
                  </div>

                  {key !== "free" && (
                    <button
                      type="button"
                      onClick={() => void handleSubscribePlan(key)}
                      className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                    >
                      {isCurrent ? `Renew ${key.toUpperCase()}` : `Upgrade to ${key.toUpperCase()}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          </>
          )}
        </div>
      )}

      {tab === "CREDITS" && (
        <div className="space-y-5 text-xs">
          {loadingWallet && !wallet ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs text-slate-500 space-y-2.5">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-500" />
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Loading your Spark Credits wallet...
              </p>
            </div>
          ) : (
          <>
          {wallet?.enabled === false && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 font-bold text-amber-800 dark:text-amber-200">
              Spark Credits spending is currently paused by platform administration. Free Launch access applies.
            </div>
          )}

          <div data-tour="credits-balance" className="rounded-3xl bg-gradient-to-r from-amber-500 to-orange-600 p-6 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-bold uppercase text-amber-100">Spark Credits Balance</p>
              <p className="mt-1 text-3xl font-extrabold">
                {wallet?.balance ?? 0} Credits
              </p>
              {wallet && !wallet.autoUse && (
                <p className="mt-1.5 text-[11px] font-semibold text-amber-100">
                  Auto-Use is OFF — turn it ON so your Spark Credits automatically pay when daily free allowances run out.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                await walletAndPlansApi.setCreditAutoUse(!wallet?.autoUse);
                await refetchWallet();
                void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] });
              }}
              className="rounded-xl bg-white/20 px-4 py-2 font-bold backdrop-blur-md cursor-pointer"
            >
              Auto-Use: {wallet ? (wallet.autoUse ? "ON" : "OFF") : "..."}
            </button>
          </div>

          <div data-tour="credits-packs" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(wallet?.packs || []).map((pack: any) => (
              <div
                key={pack.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{pack.label}</span>
                  <Zap className="h-4 w-4 text-amber-500" />
                </div>
                <p className="text-xl font-extrabold">
                  ₦{Number(pack.priceNaira).toLocaleString()}
                </p>
                <button
                  type="button"
                  disabled={wallet?.enabled === false}
                  onClick={() => void handleBuyCredits(pack)}
                  className="w-full rounded-xl bg-indigo-600 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  Buy {pack.credits} Credits
                </button>
              </div>
            ))}
          </div>

          {/* What credits pay for & Recent Transaction Ledger (matching mobile credits.tsx) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {((Array.isArray(wallet?.costs) && wallet.costs.length > 0) ||
              (!Array.isArray(wallet?.costs) && wallet?.costs && Object.keys(wallet.costs).length > 0)) && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <p className="font-extrabold text-sm flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-amber-500" />
                  What Spark Credits Pay For
                </p>
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                    launchFreeMode
                      ? "border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 text-indigo-800 dark:text-indigo-200"
                      : "border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  }`}
                >
                  {launchFreeMode
                    ? "Free Launch Mode is currently active — all study tools are unlocked for free right now, so your Spark Credits stay untouched. Once Free Launch ends, credits automatically deduct after each feature's daily free allowance."
                    : "Spark Credits deduct automatically once your daily free allowance for a feature is used (or immediately for 0-free-daily actions like Timed Mocks & Past Question Scans), with live balance updates."}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(Array.isArray(wallet.costs)
                    ? wallet.costs.map((item: any, idx: number) => ({
                        key: item?.key || String(idx),
                        label: item?.label || String(item?.key || `Action ${idx + 1}`).replace(/_/g, " "),
                        credits: Number(item?.credits ?? item?.cost ?? 1),
                      }))
                    : Object.entries(wallet.costs).map(([k, cost]: [string, any]) => ({
                        key: k,
                        label: k.replace(/_/g, " "),
                        credits: Number(typeof cost === "object" ? cost?.credits ?? cost?.cost ?? 1 : cost),
                      }))
                  ).map((row: { key: string; label: string; credits: number }) => (
                    <div key={row.key} className="flex items-center justify-between py-2">
                      <span className="capitalize text-slate-600 dark:text-slate-300">
                        {row.label}
                      </span>
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {row.credits} credit{row.credits === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <p className="font-extrabold text-sm">Recent Credit Activity</p>
              {Array.isArray(wallet?.recent) && wallet.recent.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {wallet.recent.slice(0, 12).map((tx: any, idx: number) => (
                    <div key={tx.id || idx} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-100">
                          {tx.note || (tx.action ? String(tx.action).replace(/_/g, " ") : null) || tx.reason || tx.kind || "Credit Transaction"}
                        </p>
                        {tx.createdAt && (
                          <p className="text-[10px] text-slate-400">{formatDate(tx.createdAt)}</p>
                        )}
                      </div>
                      <span
                        className={`font-mono font-extrabold ${
                          Number(tx.delta ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {Number(tx.delta ?? 0) >= 0 ? `+${tx.delta}` : tx.delta}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 py-4 text-center">No credit transactions recorded yet.</p>
              )}
            </div>
          </div>
          </>
          )}
        </div>
      )}

      {tab === "REFERRALS" && (
        loadingReferral && !referral ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-xs text-slate-500 space-y-2.5">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-emerald-500" />
            <p className="font-bold text-slate-800 dark:text-slate-100">
              Loading referral overview...
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <div className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Gift className="h-4 w-4 text-emerald-500" />
                Refer &amp; Earn ({referral?.commissionPercent ?? 20}% Commission)
              </div>
              <Link href="/app/referrals" className="text-indigo-600 font-bold hover:underline">
                Full Wallet &amp; Ledger →
              </Link>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 px-4 py-3">
              <span className="font-mono text-base font-extrabold text-indigo-600">
                {referral?.referralCode || "—"}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (referral?.referralCode) {
                    void navigator.clipboard.writeText(referral.referralCode);
                    toast.success("Referral code copied!");
                  }
                }}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-500/10 p-3">
                <p className="text-slate-500">Available Balance</p>
                <p className="mt-1 text-lg font-extrabold text-emerald-600">
                  ₦{((referral?.availableBalanceKobo ?? 0) / 100).toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl bg-indigo-500/10 p-3">
                <p className="text-slate-500">Referrals</p>
                <p className="mt-1 text-lg font-extrabold text-indigo-600">
                  {referral?.totalReferrals ?? 0}
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!resolvedName || !withdrawNaira) return;
              const bankObj = banks.find((b: any) => b.code === bankCode);
              try {
                await walletAndPlansApi.requestWithdrawal({
                  amountKobo: Math.round(Number(withdrawNaira) * 100),
                  bankCode,
                  bankName: bankObj?.name || "Bank",
                  accountNumber,
                  accountName: resolvedName,
                });
                toast.success("Withdrawal request submitted!");
                setWithdrawNaira("");
                await refetchReferral();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-indigo-500" />
              Request NUBAN Withdrawal
            </h2>
            <select
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Bank</option>
              {banks.map((b: any, idx: number) => (
                <option key={`${b.code}-${b.id ?? b.slug ?? idx}-${idx}`} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="10-digit account number"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await walletAndPlansApi.resolveBank(
                      accountNumber,
                      bankCode,
                    );
                    setResolvedName(res.accountName);
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  }
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
              >
                Verify
              </button>
            </div>
            {resolvedName && (
              <p className="font-bold text-emerald-600">{resolvedName}</p>
            )}
            <input
              type="number"
              value={withdrawNaira}
              onChange={(e) => setWithdrawNaira(e.target.value)}
              placeholder="Amount in Naira (₦)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <button
              type="submit"
              disabled={!resolvedName}
              className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              Request Payout
            </button>
          </form>
        </div>
        )
      )}

      {tab === "SETTINGS" && (
        <div className="space-y-4 text-xs">
          {/* Account Info Summary (matching mobile profile.tsx) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Role</p>
              <p className="font-bold mt-0.5">{user?.role || "STUDENT"}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Workspace</p>
              <p className="font-bold mt-0.5 truncate">
                {entitlements?.schoolName || user?.schoolName || "Independent"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Plan</p>
              <p className="font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">
                {entitlements?.launchFreeMode
                  ? "Free Launch"
                  : entitlements?.tierName || activePlanCode.toUpperCase()}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 uppercase font-bold">Referral Code</p>
              <p className="font-mono font-bold mt-0.5">{user?.referralCode || "—"}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt="Avatar"
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 font-bold">
                    {user?.fullName?.[0] || "S"}
                  </div>
                )}
                <div>
                  <p className="font-bold text-sm">Profile Photo</p>
                  <p className="text-slate-500">1:1 square crop upload</p>
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer">
                <Camera className="h-4 w-4" />
                Change
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setCropSrc(String(reader.result || ""));
                    reader.readAsDataURL(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">Appearance Theme</p>
                <p className="text-slate-500">Switch between Light and Dark mode</p>
              </div>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                {darkMode ? "Light Mode" : "Dark Mode"}
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">Install iPhone / Desktop PWA</p>
                <p className="text-slate-500">Launch StudentSpark full-screen from Home Screen</p>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-4 py-2 font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
              >
                <Smartphone className="h-4 w-4" />
                iPhone Guide
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
              <p className="font-bold text-sm flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-indigo-500" />
                Notification Channels
              </p>
              <div className="flex flex-wrap gap-3">
                {[
                  { key: "notifyPush", label: "Push Alerts" },
                  { key: "notifyInApp", label: "In-App Alerts" },
                  { key: "notifyEmail", label: "Email Digests" },
                ].map((ch) => (
                  <label key={ch.key} className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(notifPrefs?.[ch.key] ?? true)}
                      onChange={async (e) => {
                        await webApiClient.patch("/notifications/preferences", {
                          [ch.key]: e.target.checked,
                        });
                        await refetchNotifPrefs();
                        toast.success("Preference updated");
                      }}
                    />
                    {ch.label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <Link href="/support" className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:underline">
              <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support Center
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/terms" className="font-bold text-slate-600 dark:text-slate-300 hover:underline">
              Terms of Service
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/privacy" className="font-bold text-slate-600 dark:text-slate-300 hover:underline">
              Privacy Policy
            </Link>
          </div>

          {/* Delete Account */}
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 space-y-3">
            <p className="font-bold text-sm text-rose-600 dark:text-rose-300 flex items-center gap-1.5">
              <Trash2 className="h-4 w-4" />
              Delete Account
            </p>
            <p className="text-slate-500">
              Removes your personal data and study content. You&apos;ll confirm with your password.
            </p>
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white cursor-pointer"
            >
              Delete Account
            </button>
            <DeleteAccountDialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)} />
          </div>
        </div>
      )}

      {/* Avatar Crop Modal */}
      {cropSrc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/80" onClick={() => setCropSrc(null)} />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-extrabold">Crop Profile Photo</h3>
            <div className="relative h-64 w-full overflow-hidden rounded-2xl bg-slate-950">
              <Cropper
                image={cropSrc}
                crop={crop}
                zoom={zoom}
                aspect={1}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            </div>
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingAvatar || !croppedArea}
                onClick={async () => {
                  if (!croppedArea) return;
                  setSavingAvatar(true);
                  try {
                    const blob = await cropImageToBlob(cropSrc, croppedArea);
                    const fd = new FormData();
                    fd.append("file", blob, "avatar.jpg");
                    const res = await walletAndPlansApi.updateAvatar(fd);
                    if (res?.avatarUrl) updateUser({ avatarUrl: res.avatarUrl });
                    toast.success("Profile photo updated!");
                    setCropSrc(null);
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  } finally {
                    setSavingAvatar(false);
                  }
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer"
              >
                {savingAvatar ? "Saving..." : "Save Photo"}
              </button>
            </div>
          </div>
        </div>
      )}

      <IosInstallGuideModal
        open={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
      />
    </div>
  );
}

export default function StudentProfileAndWalletPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Loading account &amp; plans...</div>}>
      <StudentProfileContent />
    </Suspense>
  );
}
