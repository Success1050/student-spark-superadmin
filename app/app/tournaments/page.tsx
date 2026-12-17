"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Lock,
  Play,
  Plus,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { tournamentsApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError, WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { useModuleGate } from "@/hooks/useEntitlements";
import { AntiCheatGuard } from "@/components/security/AntiCheatGuard";
import { UserAvatar, SchoolLogo } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";

type HubFilter = "ALL" | "LIVE" | "REGISTRATION_OPEN" | "COMPLETED";
type ArenaTab = "STANDINGS" | "STREAM" | "SQUAD" | "RULES";

const CHEER_EMOJIS = ["🔥", "🏆", "👏", "⚡", "🎓"];

const STATUS_BADGE_MAP: Record<
  string,
  { label: string; variant: "rose" | "emerald" | "indigo" | "slate" | "amber" }
> = {
  LIVE: { label: "LIVE NOW", variant: "rose" },
  REGISTRATION_OPEN: { label: "OPEN", variant: "emerald" },
  DRAFT: { label: "DRAFT", variant: "slate" },
  COMPLETED: { label: "COMPLETED", variant: "indigo" },
  CANCELLED: { label: "CANCELLED", variant: "amber" },
};

function getEligibilityTags(t: {
  targetInstitutionTypes?: string[];
  allowedDepartments?: string[];
  allowedLevels?: string[];
  allowIndependentLearners?: boolean;
}) {
  const tags: string[] = [];
  if (t.targetInstitutionTypes && t.targetInstitutionTypes.length > 0) {
    tags.push(t.targetInstitutionTypes.join(" / "));
  } else {
    tags.push("All Institutions");
  }
  if (t.allowedDepartments && t.allowedDepartments.length > 0) {
    tags.push(`Depts: ${t.allowedDepartments.join(", ")}`);
  }
  if (t.allowedLevels && t.allowedLevels.length > 0) {
    tags.push(`Levels: ${t.allowedLevels.join(", ")}`);
  }
  if (t.allowIndependentLearners) {
    tags.push("Independent Allowed");
  }
  return tags;
}

function TournamentsPageContent() {
  const searchParams = useSearchParams();
  const paramId = searchParams.get("id") || searchParams.get("tournamentId");
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const schoolId = user?.schoolId || undefined;
  const isIndependent = !schoolId && String(user?.role || "").toUpperCase() === "STUDENT";
  const upperRole = String(user?.role || "").toUpperCase();
  const isStaffOrAdmin =
    upperRole === "SCHOOL_ADMIN" ||
    upperRole === "TEACHER" ||
    upperRole === "SUPER_ADMIN";
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );
  const { isModuleLocked, guardModule } = useModuleGate();
  const olympiadLocked = isModuleLocked("INTER_SCHOOL_OLYMPIADS");

  const [hubFilter, setHubFilter] = useState<HubFilter>("ALL");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [arenaTab, setArenaTab] = useState<ArenaTab>("STANDINGS");
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [cheerBurst, setCheerBurst] = useState<{
    emoji: string;
    senderName: string;
  } | null>(null);
  const [cheerMsg, setCheerMsg] = useState("");
  const socketRef = useRef<Socket | null>(null);

  // Timed Attempt State (1:1 with mobile)
  const [attempt, setAttempt] = useState<any>(null);
  const [qIdx, setQIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(20);
  const [strikesUsed, setStrikesUsed] = useState<number>(0);
  const [answerFeedback, setAnswerFeedback] = useState<{
    selectedIndex: number;
    isCorrect: boolean;
    correctIndex?: number;
    explanation?: string;
    pointsEarned: number;
  } | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [completionSummary, setCompletionSummary] = useState<{
    totalScore: number;
    accuracy?: number;
    xpEarned?: number;
  } | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const autoTimeoutFiredRef = useRef<number>(-1);

  // Create Olympiad Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newBankKey, setNewBankKey] = useState<
    "ENGINEERING_CS" | "SECONDARY_STEM" | "NATIONAL_SCHOLARS"
  >(isTertiary ? "ENGINEERING_CS" : "SECONDARY_STEM");
  const [newInstTypes, setNewInstTypes] = useState(
    isTertiary ? "UNIVERSITY, POLYTECHNIC" : "SECONDARY",
  );
  const [newAllowedDepts, setNewAllowedDepts] = useState("");
  const [newAllowedLevels, setNewAllowedLevels] = useState("");
  const [newAllowIndependent, setNewAllowIndependent] = useState(false);
  const [newQuota, setNewQuota] = useState("3");
  const [newSecondsPerQ, setNewSecondsPerQ] = useState("20");
  const [newMaxSwitches, setNewMaxSwitches] = useState("2");
  const [newPrizePool, setNewPrizePool] = useState("500 XP + Inter-School Trophy");
  const [newRequireApproval, setNewRequireApproval] = useState(true);
  const [newLaunchLive, setNewLaunchLive] = useState(true);
  const [creating, setCreating] = useState(false);

  // Host confirmation modal for End & Award XP or Cancel
  const [confirmEndAction, setConfirmEndAction] = useState<"COMPLETED" | "CANCELLED" | null>(
    null,
  );

  const {
    data: hub,
    isLoading,
    refetch: refetchHub,
  } = useQuery({
    queryKey: ["web", "tournaments", "hub", schoolId],
    queryFn: () => tournamentsApi.hub(schoolId),
  });

  const { data: detail, refetch: refetchDetail } = useQuery({
    queryKey: ["web", "tournaments", "detail", activeId, schoolId],
    queryFn: () => tournamentsApi.detail(activeId!, schoolId),
    enabled: Boolean(activeId),
  });

  const canManageSquad = Boolean(detail?.permissions?.canManageSquad);

  const {
    data: rosterData,
    isLoading: loadingRoster,
    refetch: refetchRoster,
  } = useQuery({
    queryKey: ["web", "tournaments", "roster", activeId, schoolId],
    queryFn: () => tournamentsApi.schoolRoster(activeId!, schoolId),
    enabled: Boolean(activeId && canManageSquad && arenaTab === "SQUAD"),
  });

  useEffect(() => {
    if (arenaTab === "SQUAD" && detail && !detail.permissions?.canManageSquad) {
      setArenaTab("STANDINGS");
    }
  }, [arenaTab, detail]);

  useEffect(() => {
    if (paramId) {
      setActiveId(paramId);
    }
  }, [paramId]);

  useEffect(() => {
    if (!activeId && (hub?.tournaments?.length ?? 0) > 0) {
      setActiveId(paramId || hub.tournaments[0].id);
    }
  }, [activeId, paramId, hub?.tournaments]);

  // Live Socket connection matching mobile app/tournaments/index.tsx
  useEffect(() => {
    if (!activeId || !user?.id) return;
    const socket = io(`${WEB_WS_BASE_URL}/tournaments`, {
      auth: { userId: user.id },
      query: { userId: user.id },
      transports: ["websocket", "polling"],
    });

    const joinRoom = () => {
      socket.emit("join:tournament", { tournamentId: activeId });
    };
    if (socket.connected) joinRoom();
    else socket.on("connect", joinRoom);

    socket.on("tournament:viewers", (p: { viewerCount?: number }) => {
      if (typeof p?.viewerCount === "number") setViewerCount(p.viewerCount);
    });
    socket.on("tournament:standings", () => {
      void refetchDetail();
    });
    socket.on("tournament:status", () => {
      void refetchDetail();
      void refetchHub();
    });
    socket.on("tournament:feed", () => {
      void refetchDetail();
    });
    socket.on(
      "tournament:cheer_burst",
      (p: { emoji?: string; senderName?: string }) => {
        if (p?.emoji) {
          setCheerBurst({
            emoji: p.emoji,
            senderName: p.senderName || "Supporter",
          });
          window.setTimeout(() => setCheerBurst(null), 3500);
        }
        void refetchDetail();
      },
    );

    socketRef.current = socket;
    return () => {
      socket.emit("leave:tournament", { tournamentId: activeId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [activeId, user?.id, refetchDetail, refetchHub]);

  const submitQuestionAnswer = async (selectedIndex: number) => {
    if (!attempt || !activeId || submittingAnswer || answerFeedback) return;
    const q = attempt.questions[qIdx];
    if (!q) return;

    setSubmittingAnswer(true);
    const elapsed = Date.now() - questionStartRef.current;

    try {
      const res = await tournamentsApi.submitAnswer(activeId, {
        questionId: q.id,
        selectedIndex,
        responseTimeMs: elapsed,
      });

      setAnswerFeedback({
        selectedIndex,
        isCorrect: Boolean(res.isCorrect),
        correctIndex: res.correctIndex,
        explanation: res.explanation,
        pointsEarned: Number(res.pointsEarned || 0),
      });

      window.setTimeout(async () => {
        setAnswerFeedback(null);
        setSubmittingAnswer(false);
        questionStartRef.current = Date.now();

        if (res.completed || qIdx + 1 >= attempt.questions.length) {
          setAttempt(null);
          setCompletionSummary({
            totalScore: Number(res.totalScore ?? attempt.totalScore ?? 0),
            accuracy: res.accuracyPercent ?? res.accuracy,
            xpEarned: res.xpEarned ?? res.xpAwarded,
          });
          void import("canvas-confetti").then(({ default: confetti }) => confetti({ particleCount: 70, spread: 60 }));
          await refetchDetail();
          void queryClient.invalidateQueries({ queryKey: ["web", "tournaments", "hub"] });
        } else {
          const nextQ = attempt.questions[qIdx + 1];
          setAttempt((prev: any) =>
            prev ? { ...prev, totalScore: res.totalScore } : prev,
          );
          setQIdx(qIdx + 1);
          autoTimeoutFiredRef.current = -1;
          setSecondsLeft(
            nextQ?.timeLimitSeconds || attempt.secondsPerQuestion || 20,
          );
        }
      }, 1500);
    } catch (err) {
      setSubmittingAnswer(false);
      toast.error(extractWebApiError(err));
    }
  };

  // Strict per-question countdown timer (matches mobile)
  useEffect(() => {
    if (!attempt || answerFeedback || submittingAnswer) return;
    if (secondsLeft <= 0) {
      if (autoTimeoutFiredRef.current === qIdx) return;
      autoTimeoutFiredRef.current = qIdx;
      void submitQuestionAnswer(-1);
      return;
    }
    const id = window.setInterval(
      () => setSecondsLeft((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, secondsLeft, qIdx, answerFeedback, submittingAnswer]);

  const tournaments: any[] = useMemo(() => {
    const list = hub?.tournaments || [];
    if (hubFilter === "ALL") return list;
    return list.filter((t: any) => t.status === hubFilter);
  }, [hub?.tournaments, hubFilter]);

  const tDetail = detail?.tournament;

  const handleStartOrResume = async () => {
    if (!tDetail) return;
    if (olympiadLocked && !guardModule("INTER_SCHOOL_OLYMPIADS", "Inter-School Olympiads")) {
      return;
    }
    try {
      const res = await tournamentsApi.startAttempt(tDetail.id);
      const startIndex = res.currentQuestionIndex || 0;
      const firstQ = res.questions?.[startIndex];
      questionStartRef.current = Date.now();
      autoTimeoutFiredRef.current = -1;
      setQIdx(startIndex);
      setStrikesUsed(Number(res.tabSwitchCount ?? 0));
      setSecondsLeft(
        firstQ?.timeLimitSeconds || res.secondsPerQuestion || tDetail.secondsPerQuestion || 20,
      );
      setAnswerFeedback(null);
      setCompletionSummary(null);
      setAttempt(res);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleSendCheer = async (emoji: string, customMsg?: string) => {
    if (!activeId) return;
    const msg = (customMsg ?? cheerMsg).trim();
    if (customMsg === undefined) setCheerMsg("");
    try {
      await tournamentsApi.cheer(activeId, { emoji, message: msg || undefined });
      socketRef.current?.emit("spectator:cheer", {
        tournamentId: activeId,
        emoji,
        senderName: user?.fullName || "Supporter",
      });
      await refetchDetail();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const myEntry = detail?.myEntry;
  const myElig = detail?.myEligibility;
  const canStudentJoin =
    !isStaffOrAdmin &&
    !myEntry &&
    myElig?.eligible &&
    (tDetail?.status === "REGISTRATION_OPEN" || tDetail?.status === "LIVE");
  const canEnterOrResume =
    !isStaffOrAdmin &&
    Boolean(myEntry) &&
    tDetail?.status === "LIVE" &&
    myEntry.status !== "PENDING_APPROVAL" &&
    myEntry.status !== "COMPLETED" &&
    myEntry.status !== "DISQUALIFIED";

  const hasCompeted = Boolean(
    detail?.leaderboard?.some(
      (l: any) => l.status === "COMPLETED" || (l.answeredCount ?? 0) > 0,
    ),
  );

  const studentCredentials = hub?.userProfileSummary || hub?.studentProfile;

  const handleOpenCreateModal = () => {
    if (!guardModule("INTER_SCHOOL_OLYMPIADS", "Launch Olympiad")) return;
    const inst = String(
      hub?.userProfileSummary?.institutionType || user?.institutionType || "",
    ).toUpperCase();
    if (inst === "SECONDARY") {
      setNewInstTypes("SECONDARY");
      setNewBankKey("SECONDARY_STEM");
    } else if (inst === "PRIMARY") {
      setNewInstTypes("PRIMARY");
      setNewBankKey("NATIONAL_SCHOLARS");
    } else if (
      inst === "UNIVERSITY" ||
      inst === "POLYTECHNIC" ||
      inst === "COLLEGE_OF_EDUCATION" ||
      inst === "TECHNICAL"
    ) {
      setNewInstTypes("UNIVERSITY, POLYTECHNIC");
      setNewBankKey("ENGINEERING_CS");
    } else {
      setNewInstTypes("UNIVERSITY, POLYTECHNIC");
      setNewBankKey("NATIONAL_SCHOLARS");
    }
    setCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {isIndependent
              ? "National Open Olympiads & Tournaments"
              : "Inter-School Olympiads & Tournaments"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isIndependent
              ? "Compete live in national open tournaments, test your speed & climb Scholar Ladder XP."
              : "Compete live, nominate verified delegates, watch real-time school standings & cheer your squad."}
          </p>
        </div>

        {isStaffOrAdmin && (
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Launch Olympiad
          </button>
        )}
      </div>

      {/* Student Verified Olympiad Credentials Banner (matching mobile) */}
      {!attempt && !isStaffOrAdmin && studentCredentials && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/20 px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
          <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-slate-900 dark:text-white">
              Verified Olympiad Credentials:
            </span>
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {studentCredentials.schoolName || user?.schoolName || "Independent"}
            </span>
            {studentCredentials.departmentName && (
              <span className="rounded-full bg-white dark:bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold">
                {studentCredentials.departmentName}
              </span>
            )}
            {studentCredentials.levelOrClass && (
              <span className="rounded-full bg-white dark:bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold">
                {studentCredentials.levelOrClass}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Filter Chips matching mobile */}
      {!attempt && (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "ALL", label: "All Events" },
              { key: "LIVE", label: "Live Now" },
              { key: "REGISTRATION_OPEN", label: "Registration Open" },
              { key: "COMPLETED", label: "Completed" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setHubFilter(f.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                hubFilter === f.key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Timed Live Olympiad Runner */}
      {attempt && activeId ? (
        <div className="mx-auto max-w-2xl space-y-4">
          <AntiCheatGuard
            active={Boolean(attempt && activeId)}
            label="Inter-School Olympiad"
            maxViolations={
              typeof attempt.maxTabSwitchesAllowed === "number"
                ? Math.max(1, attempt.maxTabSwitchesAllowed + 1)
                : 3
            }
            onViolation={(type) => {
              void tournamentsApi
                .reportAntiCheat(activeId, {
                  eventType: type === "TAB_SWITCH" ? "APP_BACKGROUND" : "SCREEN_BLUR",
                  detail: `Web proctoring detected ${type}`,
                })
                .then((res) => {
                  if (typeof res.strikesUsed === "number") {
                    setStrikesUsed(res.strikesUsed);
                  } else {
                    setStrikesUsed((s) => s + 1);
                  }
                  if (res.disqualified) {
                    toast.error(
                      res.disqualificationReason ||
                        "Disqualified due to anti-cheat policy.",
                    );
                    setAttempt(null);
                    void refetchDetail();
                  } else {
                    toast.warning(
                      `Anti-cheat strike ${res.strikesUsed ?? strikesUsed + 1}/${
                        attempt.maxTabSwitchesAllowed ?? 2
                      }: stay focused in the arena!`,
                    );
                  }
                })
                .catch(() => undefined);
            }}
          />

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-amber-600">
                {attempt.tournamentTitle} · Score {attempt.totalScore}
              </span>
              <div className="flex items-center gap-2 font-mono font-bold">
                <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                  Strikes: {strikesUsed}/{attempt.maxTabSwitchesAllowed ?? 2}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                    secondsLeft <= 5
                      ? "bg-rose-500/15 text-rose-600 animate-pulse"
                      : "bg-indigo-500/15 text-indigo-600"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {secondsLeft}s
                </span>
                <span>
                  Q {qIdx + 1} / {attempt.questions.length}
                </span>
              </div>
            </div>

            {attempt.questions[qIdx] && (
              <>
                <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {attempt.questions[qIdx].prompt}
                </p>
                <div className="space-y-2">
                  {attempt.questions[qIdx].options.map((opt: string, idx: number) => {
                    const isChosen = answerFeedback?.selectedIndex === idx;
                    const isCorrectOpt =
                      answerFeedback && answerFeedback.correctIndex === idx;
                    const isWrongChosen =
                      answerFeedback && isChosen && !answerFeedback.isCorrect;

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={submittingAnswer || Boolean(answerFeedback)}
                        onClick={() => void submitQuestionAnswer(idx)}
                        className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-left text-xs sm:text-sm font-semibold transition cursor-pointer ${
                          isCorrectOpt
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : isWrongChosen
                              ? "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                              : "border-slate-200 dark:border-slate-800 hover:border-indigo-500"
                        }`}
                      >
                        <span>
                          <span className="font-mono font-bold mr-2">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {opt}
                        </span>
                        {isCorrectOpt && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        {isWrongChosen && (
                          <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {answerFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      answerFeedback.isCorrect
                        ? "border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
                        : "border-rose-200 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200"
                    }`}
                  >
                    <p className="font-extrabold">
                      {answerFeedback.isCorrect
                        ? `Correct! +${answerFeedback.pointsEarned} pts`
                        : answerFeedback.selectedIndex === -1
                          ? "Time expired!"
                          : "Incorrect"}
                    </p>
                    {answerFeedback.explanation && <p>{answerFeedback.explanation}</p>}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Tournament List */}
          <div className="lg:col-span-5 space-y-3">
            {isLoading ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Loading Olympiads...
              </p>
            ) : tournaments.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                No matching Inter-School Olympiads found.
              </div>
            ) : (
              tournaments.map((t: any) => {
                const stBadge = STATUS_BADGE_MAP[t.status] || {
                  label: t.status,
                  variant: "amber" as const,
                };
                const eStatus = t.myEntry?.status;
                const actionChip = isStaffOrAdmin
                  ? t.permissions?.canControlStatus && t.permissions?.canManageSquad
                    ? "Host & Squad →"
                    : t.permissions?.canControlStatus
                      ? "Host Controls →"
                      : t.permissions?.canManageSquad
                        ? "Manage Squad →"
                        : "Watch Live →"
                  : eStatus === "COMPLETED"
                    ? `Scored ${t.myEntry?.totalScore ?? 0} pts`
                    : eStatus === "PENDING_APPROVAL"
                      ? "Pending Admin"
                      : eStatus === "PLAYING" && t.status === "LIVE"
                        ? "Resume Match →"
                        : eStatus === "REGISTERED" && t.status === "LIVE"
                          ? "Enter Arena →"
                          : eStatus === "REGISTERED"
                            ? "Entered ✓"
                            : t.myEligibility?.eligible
                              ? t.status === "LIVE"
                                ? "Join & Play →"
                                : "Open Event →"
                              : "Watch Live →";

                const isSpectatorCard = isStaffOrAdmin
                  ? Boolean(t.permissions?.isSpectatorOnly)
                  : Boolean(!t.myEntry && t.myEligibility && !t.myEligibility.eligible);

                const ruleTags = getEligibilityTags(t);

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveId(t.id);
                      setArenaTab("STANDINGS");
                    }}
                    className={`w-full rounded-2xl border p-4 text-left text-xs transition-all cursor-pointer space-y-2.5 ${
                      activeId === t.id
                        ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 shadow-xs"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={stBadge.label} variant={stBadge.variant} />
                        {t.code && (
                          <span className="font-mono text-[10px] font-bold text-slate-400">
                            {t.code}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400">
                        {t.participantsCount ?? 0} players · {t.viewerCount ?? 0} watching
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <SchoolLogo
                        logoUrl={t.hostSchool?.logoUrl}
                        name={t.hostSchool?.name || "National"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold truncate">{t.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {t.hostSchool?.name
                            ? `Hosted by ${t.hostSchool.name}`
                            : "National Platform Olympiad"}
                        </p>
                      </div>
                    </div>

                    <p className="text-slate-500">
                      {t.subjectArea} · {t.questionCount} Qs · {t.secondsPerQuestion}s/Q · Quota:{" "}
                      {t.maxParticipantsPerSchool ?? 3}/school
                    </p>

                    {/* Eligibility Rules & Institution Badges */}
                    <div className="flex flex-wrap gap-1.5">
                      {ruleTags.map((tag, i) => (
                        <span
                          key={i}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="rounded-md border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        Quota: {t.maxParticipantsPerSchool ?? 3}/school
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {t.prizePoolText ? (
                        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          🏆 {t.prizePoolText}
                        </span>
                      ) : (
                        <span />
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isSpectatorCard
                            ? "bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                            : "bg-indigo-600/10 text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {actionChip}
                      </span>
                    </div>

                    {isStaffOrAdmin && t.permissions?.isSpectatorOnly && (
                      <div className="flex items-start gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 px-2.5 py-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <Eye className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-500" />
                        <span>
                          {t.permissions.spectatorReason ||
                            "Spectator View Only (Watch standings & live stream)"}
                        </span>
                      </div>
                    )}

                    {!isStaffOrAdmin && t.myEligibility && (
                      <div
                        className={`flex items-start gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold ${
                          t.myEligibility.eligible
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {t.myEligibility.eligible ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        )}
                        <span>
                          {t.myEligibility.eligible
                            ? t.requireAdminApproval
                              ? "Verified Eligible · Requires School Admin Approval / Nomination"
                              : "Verified Eligible · Open for Instant Entry"
                            : t.myEligibility.reasons?.[0] ||
                              "Not eligible for this Olympiad bracket"}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Arena Details */}
          <div className="lg:col-span-7">
            {!detail || !tDetail ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                <Trophy className="h-10 w-10 text-amber-400 mb-2" />
                Select a tournament to participate, view live standings, manage your school squad, or cheer.
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5 text-xs">
                {/* Arena Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        status={STATUS_BADGE_MAP[tDetail.status]?.label || tDetail.status}
                        variant={STATUS_BADGE_MAP[tDetail.status]?.variant || "amber"}
                      />
                      {tDetail.code && (
                        <span className="font-mono text-[10px] font-bold text-slate-400">
                          {tDetail.code}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        <Eye className="h-3 w-3" /> {viewerCount || tDetail.viewerCount || 0} live
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-extrabold">{tDetail.title}</h2>
                    <p className="text-slate-500">
                      {tDetail.subjectArea} · Prize:{" "}
                      {tDetail.prizePoolText || (isTertiary ? "XP & Campus Honor" : "XP & School Honor")}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {getEligibilityTags(tDetail).map((tag, i) => (
                        <span
                          key={i}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Role / Status Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    {canStudentJoin && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!guardModule("INTER_SCHOOL_OLYMPIADS", "Inter-School Olympiads")) return;
                          try {
                            await tournamentsApi.join(tDetail.id);
                            await refetchDetail();
                            await refetchHub();
                            toast.success("Registered for tournament!");
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          }
                        }}
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 font-bold text-white cursor-pointer"
                      >
                        Register Squad Spot
                      </button>
                    )}

                    {canEnterOrResume && (
                      <button
                        type="button"
                        onClick={() => void handleStartOrResume()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-bold text-white cursor-pointer shadow-sm"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {myEntry?.status === "PLAYING"
                          ? "Resume Live Timed Round →"
                          : "Enter Live Arena →"}
                      </button>
                    )}

                    {detail.permissions?.canControlStatus &&
                      tDetail.status === "REGISTRATION_OPEN" && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await tournamentsApi.updateStatus(tDetail.id, "LIVE");
                              toast.success("Olympiad is now LIVE!");
                              await refetchDetail();
                              await refetchHub();
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                        >
                          <Radio className="h-3.5 w-3.5" /> Launch Live
                        </button>
                      )}

                    {detail.permissions?.canControlStatus && tDetail.status === "LIVE" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmEndAction("COMPLETED")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                        >
                          <Trophy className="h-3.5 w-3.5" /> End &amp; Award XP
                        </button>
                        {!hasCompeted && (
                          <button
                            type="button"
                            onClick={() => setConfirmEndAction("CANCELLED")}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-300 dark:border-rose-700 px-3 py-2 font-bold text-rose-600 cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" /> Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Student Entry State Status Cards (matching mobile) */}
                {!isStaffOrAdmin && (
                  <>
                    {myEntry?.status === "PENDING_APPROVAL" && (
                      <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-center gap-2.5 text-amber-800 dark:text-amber-200">
                        <Clock className="h-4 w-4 shrink-0" />
                        <span>
                          <strong>Pending School Admin / Teacher Approval:</strong> Your spot request is queued ({detail.schoolQuota?.used ?? 0}/{detail.schoolQuota?.max ?? 3} school quota used).
                        </span>
                      </div>
                    )}

                    {myEntry?.status === "REGISTERED" && tDetail.status !== "LIVE" && (
                      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center gap-2.5 text-emerald-800 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          <strong>Registered &amp; Approved!</strong> Waiting for host to switch event to LIVE NOW.
                        </span>
                      </div>
                    )}

                    {myEntry?.status === "COMPLETED" && (
                      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-200">
                        <span className="font-extrabold">
                          ✅ Completed! Final Score: {myEntry.totalScore} pts ({myEntry.correctCount ?? 0}/{tDetail.questionCount} correct)
                        </span>
                      </div>
                    )}

                    {myEntry?.status === "DISQUALIFIED" && (
                      <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 flex items-center gap-2.5 text-rose-800 dark:text-rose-200">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>
                          Disqualified ({myEntry.disqualificationReason || "Anti-cheat limit exceeded"}). You can continue cheering as a spectator below.
                        </span>
                      </div>
                    )}

                    {!myEntry && myElig && !myElig.eligible && (
                      <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
                        <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold">Spectator Only — Entry Restricted</p>
                          <p className="text-[11px] mt-0.5">
                            {(myElig.reasons || []).join(" · ") || "Not eligible to compete in this bracket."}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Role Context Banner */}
                {detail.permissions?.canManageSquad ? (
                  <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SchoolLogo name={detail.schoolQuota?.schoolName || "School"} size="sm" />
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-900 dark:text-white truncate">
                          {detail.schoolQuota?.schoolName} Squad
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {detail.schoolQuota?.used ?? 0} / {detail.schoolQuota?.max ?? 3} verified delegate slots occupied
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setArenaTab("SQUAD")}
                      className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                    >
                      Manage Squad
                    </button>
                  </div>
                ) : detail.permissions?.isSpectatorOnly ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2 text-slate-600 dark:text-slate-300">
                    <div className="flex items-start gap-2.5">
                      <Eye className="h-4 w-4 shrink-0 mt-0.5 text-indigo-500" />
                      <div className="space-y-0.5">
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          Live Spectator View Only
                        </p>
                        <p className="text-[11px]">
                          {detail.permissions?.spectatorReason ||
                            "Live Spectator Mode: Watch real-time school standings and send cheers."}
                        </p>
                      </div>
                    </div>
                    {arenaTab !== "STREAM" && (
                      <button
                        type="button"
                        onClick={() => setArenaTab("STREAM")}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Watch Live Spectator Stream →
                      </button>
                    )}
                  </div>
                ) : null}

                {/* Arena Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                  {(
                    [
                      { key: "STANDINGS", label: "Standings" },
                      {
                        key: "STREAM",
                        label: `Live Feed (${(detail.spectatorFeed || []).length})`,
                      },
                      ...(canManageSquad
                        ? [{ key: "SQUAD" as const, label: "Squad & Nominations" }]
                        : []),
                      { key: "RULES", label: "Rules & Anti-Cheat" },
                    ] as Array<{ key: ArenaTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setArenaTab(t.key)}
                      className={`rounded-xl px-3.5 py-1.5 font-bold cursor-pointer transition ${
                        arenaTab === t.key
                          ? "bg-slate-900 text-white dark:bg-indigo-600"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {cheerBurst && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-center font-bold text-amber-700 dark:text-amber-300">
                    {cheerBurst.emoji} {cheerBurst.senderName} cheered for the arena!
                  </div>
                )}

                {arenaTab === "STANDINGS" && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="font-extrabold uppercase text-[11px] text-slate-400">
                        School Standings ({(detail.schoolStandings || []).length})
                      </p>
                      {(detail.schoolStandings || []).length === 0 ? (
                        <p className="text-slate-400 py-2">
                          No verified delegates yet. Nominate students in Squad tab!
                        </p>
                      ) : (
                        detail.schoolStandings.map((s: any, idx: number) => (
                          <div
                            key={s.schoolId || s.schoolName}
                            className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-black text-base w-6 text-center">
                                {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${s.rank}`}
                              </span>
                              <SchoolLogo logoUrl={s.logoUrl} name={s.schoolName} size="sm" />
                              <div className="min-w-0">
                                <p className="font-bold truncate">
                                  {s.schoolName} ({s.schoolCode})
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {s.delegatesCount} delegate(s) · {s.accuracyPercent ?? 0}% accuracy
                                  {s.topDelegateName ? ` · MVP: ${s.topDelegateName}` : ""}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono font-extrabold text-indigo-600 shrink-0">
                              {s.totalScore} pts
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="font-extrabold uppercase text-[11px] text-slate-400">
                        Individual Delegates ({(detail.leaderboard || []).length})
                      </p>
                      {(detail.leaderboard || []).length === 0 ? (
                        <p className="text-slate-400 py-2">
                          Waiting for delegates to enter the arena.
                        </p>
                      ) : (
                        detail.leaderboard.map((item: any) => (
                          <div
                            key={item.entryId}
                            className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-black text-slate-500 w-6">
                                {item.rank ? `#${item.rank}` : "DQ"}
                              </span>
                              <UserAvatar
                                avatarUrl={item.avatarUrl}
                                name={item.fullName}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="font-bold truncate">
                                  {item.fullName}{" "}
                                  <span className="text-indigo-500 font-mono">
                                    [{item.schoolCode}]
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {item.verifiedDepartmentName || "General"} ·{" "}
                                  {item.verifiedLevelOrClass || "Verified"} · {item.status}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono font-extrabold text-indigo-600">
                                {item.totalScore} pts
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {item.answeredCount}/{item.totalQuestions} Qs
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {arenaTab === "STREAM" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {CHEER_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => void handleSendCheer(em, "")}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-base hover:scale-105 transition cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendCheer("🔥");
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={cheerMsg}
                        onChange={(e) => setCheerMsg(e.target.value)}
                        placeholder="Send a live cheer to your school squad..."
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-2 font-bold text-white cursor-pointer"
                      >
                        <Flame className="h-3.5 w-3.5" /> Cheer
                      </button>
                    </form>

                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {(detail.spectatorFeed || []).length === 0 ? (
                        <p className="py-6 text-center text-slate-400">
                          No live stream commentary or cheers yet. Send the first cheer!
                        </p>
                      ) : (
                        detail.spectatorFeed.map((ev: any) => {
                          const isViolation = ev.eventType === "VIOLATION";
                          const isMilestone = ev.eventType === "MILESTONE";
                          const actor = ev.user?.fullName || ev.senderName;
                          return (
                            <div
                              key={ev.id}
                              className={`rounded-xl border px-3 py-2 flex items-center gap-2 ${
                                isViolation
                                  ? "border-rose-200 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30"
                                  : isMilestone
                                    ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                                    : "border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60"
                              }`}
                            >
                              <span className="text-base">{ev.emoji || "📣"}</span>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-slate-800 dark:text-slate-200">
                                  {actor && !String(ev.message || "").includes(actor)
                                    ? `${actor}: `
                                    : ""}
                                  {ev.message}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {ev.eventType}
                                  {ev.createdAt
                                    ? ` · ${new Date(ev.createdAt).toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {arenaTab === "SQUAD" && canManageSquad && (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 font-bold flex items-center justify-between">
                      <span>School Delegation Quota</span>
                      <span>
                        {rosterData?.schoolQuota?.used ?? detail.schoolQuota?.used ?? 0} /{" "}
                        {rosterData?.schoolQuota?.max ?? detail.schoolQuota?.max ?? 3} delegates
                      </span>
                    </div>

                    {loadingRoster ? (
                      <p className="py-6 text-center text-slate-400">
                        Loading verified school roster...
                      </p>
                    ) : (rosterData?.roster || []).length === 0 ? (
                      <p className="py-6 text-center text-slate-400">
                        No students found in your school roster for this Olympiad.
                      </p>
                    ) : (
                      (rosterData.roster || []).map((st: any) => {
                        const entryStatus = st.entry?.status;
                        return (
                          <div
                            key={st.studentId}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-slate-800 p-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                avatarUrl={st.avatarUrl}
                                name={st.fullName}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="font-bold truncate">{st.fullName}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {st.departmentName || "General"} ·{" "}
                                  {st.levelOrClass || "Unassigned"}
                                  {st.matricOrAdmissionNo ? ` · ${st.matricOrAdmissionNo}` : ""}
                                </p>
                                {!st.eligibility?.eligible && (
                                  <p className="text-[10px] text-rose-500 mt-0.5">
                                    Blocked: {st.eligibility?.reasons?.[0]}
                                  </p>
                                )}
                              </div>
                            </div>

                            {entryStatus === "PENDING_APPROVAL" && st.entry ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await tournamentsApi.approveEntry(tDetail.id, st.entry.id);
                                  toast.success(`Approved ${st.fullName}!`);
                                  await refetchRoster();
                                  await refetchDetail();
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer shrink-0"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                              </button>
                            ) : entryStatus && st.entry ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await tournamentsApi.withdrawEntry(tDetail.id, st.entry.id);
                                  toast.success("Removed from squad.");
                                  await refetchRoster();
                                  await refetchDetail();
                                }}
                                className="rounded-xl bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 font-bold text-rose-600 cursor-pointer shrink-0"
                              >
                                {entryStatus === "COMPLETED" ? `${st.entry.totalScore} pts` : "Remove"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!st.eligibility?.eligible}
                                onClick={async () => {
                                  try {
                                    await tournamentsApi.registerStudents(
                                      tDetail.id,
                                      [st.studentId],
                                      schoolId,
                                    );
                                    toast.success(`Nominated ${st.fullName}!`);
                                    await refetchRoster();
                                    await refetchDetail();
                                  } catch (err) {
                                    toast.error(extractWebApiError(err));
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-40 shrink-0"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                {st.eligibility?.eligible ? "Nominate" : "Blocked"}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {arenaTab === "RULES" && (
                  <div className="space-y-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
                    <p className="font-extrabold text-sm flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-emerald-500" /> Olympiad Rules &amp; Proctoring
                    </p>
                    <div className="grid grid-cols-2 gap-3 text-[11px]">
                      <div>
                        <p className="text-slate-400">Questions</p>
                        <p className="font-bold">{tDetail.questionCount}</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Time Per Question</p>
                        <p className="font-bold">{tDetail.secondsPerQuestion} seconds</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Max Tab Switches</p>
                        <p className="font-bold">{tDetail.maxTabSwitchesAllowed} strikes</p>
                      </div>
                      <div>
                        <p className="text-slate-400">School Squad Quota</p>
                        <p className="font-bold">{tDetail.maxParticipantsPerSchool} delegates max</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Target Institutions</p>
                        <p className="font-bold">
                          {(tDetail.targetInstitutionTypes || []).join(", ") || "All Schools"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Allowed Departments</p>
                        <p className="font-bold">
                          {(tDetail.allowedDepartments || []).join(", ") || "All Departments"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Allowed Levels / Classes</p>
                        <p className="font-bold">
                          {(tDetail.allowedLevels || []).join(", ") || "All Levels"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-400">Podium XP Rewards</p>
                        <p className="font-bold">
                          1st: +{tDetail.xpRewardFirst ?? 500} · 2nd: +{tDetail.xpRewardSecond ?? 300} · 3rd:{" "}
                          +{tDetail.xpRewardThird ?? 150} XP
                        </p>
                      </div>
                    </div>
                    {tDetail.description && (
                      <p className="text-slate-600 dark:text-slate-300 pt-1">{tDetail.description}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Completion Summary Modal */}
      <ModalDialog
        open={Boolean(completionSummary)}
        onClose={() => setCompletionSummary(null)}
        title="Olympiad Round Completed!"
        subtitle="Your official score has been synced to Live Standings"
        maxWidthClass="max-w-sm"
      >
        {completionSummary && (
          <div className="space-y-4 text-center text-xs">
            <Trophy className="mx-auto h-12 w-12 text-amber-500" />
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <p className="text-slate-400">Total Score</p>
                <p className="text-lg font-extrabold text-indigo-600">
                  {completionSummary.totalScore} pts
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <p className="text-slate-400">XP Reward</p>
                <p className="text-lg font-extrabold text-emerald-600">
                  +{completionSummary.xpEarned ?? 0} XP
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCompletionSummary(null)}
              className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
            >
              View Live Standings
            </button>
          </div>
        )}
      </ModalDialog>

      {/* Host End / Cancel Confirmation Modal */}
      <ModalDialog
        open={Boolean(confirmEndAction && tDetail)}
        onClose={() => setConfirmEndAction(null)}
        title={confirmEndAction === "CANCELLED" ? "Cancel Olympiad?" : "Finalize Olympiad & Award XP?"}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            {confirmEndAction === "CANCELLED"
              ? "Cancelling ends this event without awarding podium XP."
              : hasCompeted
                ? "This closes the arena immediately and awards podium XP to top schools and delegates."
                : "At least one delegate must answer questions before awarding podium XP."}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEndAction(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={confirmEndAction === "COMPLETED" && !hasCompeted}
              onClick={async () => {
                if (!tDetail || !confirmEndAction) return;
                try {
                  await tournamentsApi.updateStatus(tDetail.id, confirmEndAction);
                  toast.success(
                    confirmEndAction === "CANCELLED"
                      ? "Olympiad cancelled."
                      : "Olympiad ended & podium awards finalized!",
                  );
                  setConfirmEndAction(null);
                  await refetchDetail();
                  await refetchHub();
                } catch (err) {
                  toast.error(extractWebApiError(err));
                }
              }}
              className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-40 cursor-pointer"
            >
              Confirm
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Full Create / Launch Olympiad Modal (matching mobile) */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Launch Inter-School Olympiad"
        subtitle="Configure eligibility brackets, proctoring strikes, quota & rewards"
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newTitle.trim() || !newSubject.trim()) return;
            setCreating(true);
            try {
              await tournamentsApi.create(
                {
                  title: newTitle.trim(),
                  description: newDesc.trim() || undefined,
                  subjectArea: newSubject.trim(),
                  questionBankKey: newBankKey,
                  targetInstitutionTypes: newInstTypes
                    .split(",")
                    .map((x) => x.trim().toUpperCase())
                    .filter(Boolean),
                  allowedDepartments: newAllowedDepts
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                  allowedLevels: newAllowedLevels
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                  allowIndependentLearners: newAllowIndependent,
                  maxParticipantsPerSchool: parseInt(newQuota, 10) || 3,
                  secondsPerQuestion: parseInt(newSecondsPerQ, 10) || 20,
                  maxTabSwitchesAllowed: parseInt(newMaxSwitches, 10) ?? 2,
                  requireAdminApproval: newRequireApproval,
                  prizePoolText: newPrizePool.trim() || undefined,
                  status: newLaunchLive ? "LIVE" : "REGISTRATION_OPEN",
                },
                schoolId,
              );
              toast.success("Olympiad launched!");
              setCreateOpen(false);
              setNewTitle("");
              setNewDesc("");
              setNewSubject("");
              await refetchHub();
            } catch (err) {
              toast.error(extractWebApiError(err));
            } finally {
              setCreating(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <input
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Olympiad Title *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <input
            required
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="Subject Area (e.g. Junior Secondary STEM) *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <textarea
            rows={2}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Description / syllabus focus (optional)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newBankKey}
              onChange={(e) => setNewBankKey(e.target.value as any)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            >
              <option value="SECONDARY_STEM">Secondary STEM Bank</option>
              <option value="ENGINEERING_CS">Engineering &amp; CSC Bank</option>
              <option value="NATIONAL_SCHOLARS">National Scholars Bank</option>
            </select>
            <input
              value={newInstTypes}
              onChange={(e) => setNewInstTypes(e.target.value)}
              placeholder="Target Types (e.g. SECONDARY)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={newAllowedDepts}
              onChange={(e) => setNewAllowedDepts(e.target.value)}
              placeholder="Allowed Departments (comma-sep)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={newAllowedLevels}
              onChange={(e) => setNewAllowedLevels(e.target.value)}
              placeholder="Allowed Levels (e.g. SS 1, SS 2)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              value={newQuota}
              onChange={(e) => setNewQuota(e.target.value)}
              placeholder="Quota/School"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              type="number"
              min={10}
              value={newSecondsPerQ}
              onChange={(e) => setNewSecondsPerQ(e.target.value)}
              placeholder="Sec/Q"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              max={5}
              value={newMaxSwitches}
              onChange={(e) => setNewMaxSwitches(e.target.value)}
              placeholder="Max Strikes"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <input
            value={newPrizePool}
            onChange={(e) => setNewPrizePool(e.target.value)}
            placeholder="Prize Pool Text"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={newRequireApproval}
                onChange={(e) => setNewRequireApproval(e.target.checked)}
              />
              Require Admin Approval
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={newAllowIndependent}
                onChange={(e) => setNewAllowIndependent(e.target.checked)}
              />
              Allow Independent Learners
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={newLaunchLive}
                onChange={(e) => setNewLaunchLive(e.target.checked)}
              />
              Go LIVE Immediately
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {creating ? "Launching..." : "Launch Olympiad"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export default function TournamentsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-xs text-slate-400">
          Loading olympiads...
        </div>
      }
    >
      <TournamentsPageContent />
    </Suspense>
  );
}
