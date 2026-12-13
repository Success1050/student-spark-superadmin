"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Ban,
  Coins,
  Crown,
  HelpCircle,
  Lock,
  LogOut,
  Send,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import {
  onEnforcementEvent,
  type EnforcementEventDetail,
} from "@/lib/api/enforcement-events";
import { walletAndPlansApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError, logoutWebSession } from "@/lib/api/web-client";
import { useCreditWallet } from "@/hooks/useEntitlements";
import { ModalDialog } from "@/components/ui/ModalDialog";

const MODULE_LABELS: Record<string, string> = {
  CLASS_NOTES: "Class & Lecture Notes",
  CBT_ASSESSMENTS: "CBT & Quizzes",
  EXAM_PAPER_GENERATOR: "AI Exam Paper Generator",
  ATTENDANCE: "Attendance & PINs",
  AUTO_GRADING_REPORT_CARDS: "Grading & Report Cards",
  PARENT_TERMINAL_REPORTS: "Parent Portal & Reports",
  PROMOTIONS_ENGINE: "Class Promotions",
  FEE_COLLECTION: "School Finance & Fee Collection",
  FINANCE_FEE_PORTAL: "School Finance & Bursary",
  STUDY_COMMUNITIES: "Study Communities & DMs",
  INTER_SCHOOL_OLYMPIADS: "Inter-School Olympiads",
  ELIBRARY_MARKETPLACE: "E-Library & Bookstore",
  COURSE_REP_PORTAL: "Course Rep & Venue Hub",
  LECTURER_ROYALTIES: "Lecturer Royalties & Payouts",
  SUG_GOVERNANCE: "SUG Hub & Elections",
  INSTITUTION_VACANCIES: "School Job Vacancies",
  DEPARTMENTAL_PQ_ARCHIVE: "10-Yr Departmental PQs",
  AI_STUDY_TOOLS: "AI Tutor & Study Studio",
  AI_LIVE_STUDY_TOOLS: "AI Tutor & Study Tools",
  NOTES_AI: "AI Notes & Studio",
  STUDY_PLANNER: "Study Planner & Exam Tracks",
  STUDY_PLANS: "Study Planner & Drills",
  PQ_PREDICTOR: "Past Questions & AI Predictor",
  PAST_QUESTIONS: "Past Questions & Predictor",
  VISION_OCR: "Scanned PDF Vision OCR",
  AI_TUTOR: "Personal AI Tutor",
  GAMES_ARCADE: "Games Arcade",
  GAMIFIED_ARCADE: "Games Arcade",
  OPPORTUNITIES_HUB: "Scholarships & Opportunities",
};

function labelForModule(key?: string): string {
  if (!key) return "Premium Module";
  return MODULE_LABELS[key] || key.replace(/_/g, " ");
}

export function EnforcementModals() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const { wallet, invalidate: invalidateWallet } = useCreditWallet(Boolean(user?.id));

  const [activeEvent, setActiveEvent] = useState<EnforcementEventDetail | null>(null);
  const [requestingRenewal, setRequestingRenewal] = useState(false);
  const [togglingAutoUse, setTogglingAutoUse] = useState(false);

  useEffect(() => {
    return onEnforcementEvent((detail) => {
      setActiveEvent(detail);
    });
  }, []);

  const isSuspendedFromSnap = Boolean(
    entitlements?.accountSuspended || entitlements?.schoolSuspended || entitlements?.isSuspended,
  );
  const suspensionKind: "ACCOUNT" | "SCHOOL" = entitlements?.accountSuspended
    ? "ACCOUNT"
    : activeEvent?.suspensionKind === "ACCOUNT"
      ? "ACCOUNT"
      : "SCHOOL";
  const showSuspended =
    isSuspendedFromSnap || activeEvent?.kind === "SUSPENDED";
  const suspensionReason =
    entitlements?.suspensionReason ||
    entitlements?.accountSuspensionReason ||
    activeEvent?.suspensionReason ||
    activeEvent?.message;

  const isStudent = String(user?.role || "").toUpperCase() === "STUDENT";
  const isSchoolUser = Boolean(entitlements?.isInstitutional ?? user?.schoolId);

  const handleRequestRenewal = async () => {
    setRequestingRenewal(true);
    try {
      const res = await walletAndPlansApi.requestSchoolRenewal();
      toast.success(
        res?.message || "Renewal request sent to your School Administrator!",
      );
      setActiveEvent(null);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRequestingRenewal(false);
    }
  };

  const handleToggleAutoUse = async () => {
    if (togglingAutoUse) return;
    const currentAuto = Boolean(wallet?.autoUse ?? activeEvent?.autoUseCredits);
    setTogglingAutoUse(true);
    try {
      await walletAndPlansApi.setCreditAutoUse(!currentAuto);
      toast.success(
        !currentAuto
          ? "Auto-Use Spark Credits turned ON."
          : "Auto-Use Spark Credits turned OFF.",
      );
      invalidateWallet();
      setActiveEvent((prev) =>
        prev ? { ...prev, autoUseCredits: !currentAuto } : prev,
      );
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setTogglingAutoUse(false);
    }
  };

  const handleEnableAutoUseAndContinue = async () => {
    if (togglingAutoUse) return;
    setTogglingAutoUse(true);
    try {
      await walletAndPlansApi.setCreditAutoUse(true);
      invalidateWallet();
      void queryClient.invalidateQueries({ queryKey: ["web", "credits"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"], refetchType: "all" });
      toast.success("Auto-Use Spark Credits enabled — tap again to continue!");
      setActiveEvent(null);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setTogglingAutoUse(false);
    }
  };

  const resolvedBalance = wallet?.balance ?? activeEvent?.creditBalance ?? 0;
  const resolvedCost = activeEvent?.creditCost ?? 1;
  const resolvedAutoUse = Boolean(wallet?.autoUse ?? activeEvent?.autoUseCredits);
  const canQuickEnableAutoUse =
    Boolean(activeEvent?.canBuyCredits !== false) &&
    resolvedBalance >= resolvedCost &&
    !resolvedAutoUse;

  return (
    <>
      {/* 1. Full-screen Suspension Blocker */}
      {showSuspended && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl border border-rose-500/40 bg-white dark:bg-slate-900 p-6 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600">
              <Ban className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {suspensionKind === "ACCOUNT"
                  ? "Account Access Suspended"
                  : "Institution Workspace Suspended"}
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {suspensionReason ||
                  (suspensionKind === "ACCOUNT"
                    ? "Your StudentSpark account has been temporarily suspended by platform administration."
                    : "Your institution's workspace access is currently suspended. Please contact your School Administrator or StudentSpark Support.")}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => router.push("/support")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
                Contact Support
              </button>
              <button
                type="button"
                onClick={() => logoutWebSession()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Module Lock Modal */}
      <ModalDialog
        open={!showSuspended && activeEvent?.kind === "MODULE_LOCKED"}
        onClose={() => setActiveEvent(null)}
        title={
          activeEvent?.isPlanExpired
            ? "Subscription Expired"
            : "Module Locked by Subscription"
        }
        subtitle={
          activeEvent?.tierName
            ? `Current Plan: ${activeEvent.tierName}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {activeEvent?.kind === "MODULE_LOCKED" && (
          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4">
              <Lock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold text-amber-900 dark:text-amber-200">
                  {labelForModule(activeEvent.moduleKey || activeEvent.requiredModules?.[0])}
                </p>
                <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                  {activeEvent.message ||
                    (isSchoolUser
                      ? "This feature is not included in your institution's current tier or the school subscription has expired."
                      : "This feature requires a Premium or Pro Scholar subscription.")}
                </p>
              </div>
            </div>

            {activeEvent.canBuyCredits && isStudent && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                    <Coins className="h-4 w-4 text-amber-500" />
                    Your Spark Credits Balance
                  </span>
                  <span className="font-mono font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                    {resolvedBalance} credits
                  </span>
                </div>
                {activeEvent.creditCost ? (
                  <p className="text-[11px] text-slate-500">
                    Action cost: <strong>{activeEvent.creditCost} Spark Credit{activeEvent.creditCost === 1 ? "" : "s"}</strong> per run.
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">Auto-use Spark Credits</p>
                    <p className="text-[11px] text-slate-500">
                      Automatically spend credits for extra actions
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={togglingAutoUse}
                    onClick={() => void handleToggleAutoUse()}
                    className={`rounded-xl px-3 py-1.5 font-bold text-white cursor-pointer ${
                      resolvedAutoUse ? "bg-emerald-600" : "bg-slate-600"
                    }`}
                  >
                    {togglingAutoUse ? "..." : resolvedAutoUse ? "ON" : "OFF"}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              {canQuickEnableAutoUse && activeEvent.canBuyCredits && isStudent && (
                <button
                  type="button"
                  disabled={togglingAutoUse}
                  onClick={() => void handleEnableAutoUseAndContinue()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 font-bold text-white cursor-pointer"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {togglingAutoUse ? "Enabling..." : "Turn ON Auto-Use & Use Credits"}
                </button>
              )}
              {isStudent && activeEvent.canBuyCredits && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvent(null);
                    router.push("/app/profile?tab=CREDITS");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 font-bold text-slate-950 cursor-pointer"
                >
                  <Coins className="h-3.5 w-3.5" />
                  Top Up Credits
                </button>
              )}
              {isSchoolUser ? (
                <button
                  type="button"
                  disabled={requestingRenewal}
                  onClick={() => void handleRequestRenewal()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {requestingRenewal ? "Sending..." : "Request School Plan Renewal"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvent(null);
                    router.push("/app/profile?tab=PLANS");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 font-bold text-white cursor-pointer"
                >
                  <Crown className="h-3.5 w-3.5" />
                  View &amp; Upgrade Plans
                </button>
              )}
              {isStudent && isSchoolUser && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEvent(null);
                    router.push("/app/profile?tab=PLANS");
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  View Plans
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* 3. Quota / Spark Credits Prompt Modal */}
      <ModalDialog
        open={!showSuspended && activeEvent?.kind === "CREDIT_PROMPT"}
        onClose={() => setActiveEvent(null)}
        title={activeEvent?.title || "Daily Limit Reached"}
        subtitle={
          activeEvent?.kind === "CREDIT_PROMPT" && activeEvent.canBuyCredits === false
            ? "This feature comes with a plan. Upgrade to unlock it."
            : "Use Spark Credits or upgrade to continue studying without limits"
        }
        maxWidthClass="max-w-md"
      >
        {activeEvent?.kind === "CREDIT_PROMPT" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-2">
              <div className="flex items-center gap-2 font-extrabold text-indigo-900 dark:text-indigo-200">
                <Zap className="h-4 w-4 text-amber-500" />
                <span>{activeEvent.message || "You've reached your daily free allowance for this action."}</span>
              </div>
              {activeEvent.limit ? (
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Daily usage: <strong>{activeEvent.usedToday ?? activeEvent.limit} / {activeEvent.limit}</strong> used today
                </p>
              ) : null}
            </div>

            {activeEvent.canBuyCredits !== false && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                    <Coins className="h-4 w-4 text-amber-500" />
                    Your Spark Credits Balance
                  </span>
                  <span className="font-mono font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                    {wallet?.balance ?? activeEvent.creditBalance ?? 0} credits
                  </span>
                </div>

                {activeEvent.creditCost ? (
                  <p className="text-[11px] text-slate-500">
                    Action cost: <strong>{activeEvent.creditCost} Spark Credit{activeEvent.creditCost === 1 ? "" : "s"}</strong> per extra run.
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">Auto-use Spark Credits</p>
                    <p className="text-[11px] text-slate-500">
                      Automatically spend credits after free daily limits run out
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={togglingAutoUse}
                    onClick={() => void handleToggleAutoUse()}
                    className={`rounded-xl px-3 py-1.5 font-bold text-white cursor-pointer ${
                      wallet?.autoUse ?? activeEvent.autoUseCredits
                        ? "bg-emerald-600"
                        : "bg-slate-600"
                    }`}
                  >
                    {togglingAutoUse
                      ? "..."
                      : (wallet?.autoUse ?? activeEvent.autoUseCredits)
                        ? "ON"
                        : "OFF"}
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              {isStudent && canQuickEnableAutoUse && (
                <button
                  type="button"
                  disabled={togglingAutoUse}
                  onClick={() => void handleEnableAutoUseAndContinue()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 font-bold text-white cursor-pointer"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {togglingAutoUse ? "Enabling..." : "Turn ON Auto-Use & Use Credits"}
                </button>
              )}
              {isStudent && (
                <>
                  {activeEvent.canBuyCredits !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveEvent(null);
                        router.push("/app/profile?tab=CREDITS");
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 font-bold text-slate-950 cursor-pointer"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      Top Up Credits
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveEvent(null);
                      router.push("/app/profile?tab=PLANS");
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 font-bold text-white cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Upgrade Plan
                  </button>
                </>
              )}
              {!isStudent && isSchoolUser && (
                <button
                  type="button"
                  disabled={requestingRenewal}
                  onClick={() => void handleRequestRenewal()}
                  className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white cursor-pointer"
                >
                  {requestingRenewal ? "Requesting..." : "Request School Renewal"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveEvent(null);
                  void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] });
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* 4. Plan Seat Limit Reached Modal */}
      <ModalDialog
        open={!showSuspended && activeEvent?.kind === "SEAT_LIMIT"}
        onClose={() => setActiveEvent(null)}
        title={activeEvent?.title || "Plan Seat Limit Reached"}
        subtitle={
          activeEvent?.planName
            ? `${activeEvent.planName} · Institutional Seat Allowance`
            : "Institutional Seat Allowance"
        }
        maxWidthClass="max-w-md"
      >
        {activeEvent?.kind === "SEAT_LIMIT" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-2">
              <div className="flex items-start gap-2 font-bold text-rose-700 dark:text-rose-200">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>
                  {activeEvent.message ||
                    "Your school has reached the maximum seats included in its current plan."}
                </span>
              </div>
              {typeof activeEvent.used === "number" && typeof activeEvent.limit === "number" && (
                <p className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                  {activeEvent.used.toLocaleString()} of {activeEvent.limit.toLocaleString()}{" "}
                  {activeEvent.seatKind === "staff" ? "staff" : "student"} seats used
                  {activeEvent.planName ? ` · ${activeEvent.planName}` : ""}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {isSchoolUser && (
                <button
                  type="button"
                  disabled={requestingRenewal}
                  onClick={() => void handleRequestRenewal()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 font-bold text-white cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {requestingRenewal ? "Requesting..." : "Request Plan Upgrade"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
}

export function PremiumLimitBadge({ text }: { text?: string | null }) {
  if (!text) return null;
  const isLimit = text.toLowerCase().includes("limit");
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
        isLimit
          ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
          : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
      }`}
    >
      {text}
    </span>
  );
}
