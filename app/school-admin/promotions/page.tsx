"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  GraduationCap,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";
import { formatDateTime, formatRelativeTime } from "@/lib/utils/format";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { UserAvatar } from "@/components/ui/Avatars";

type PromotionDecision = "PROMOTED" | "ON_TRIAL" | "REPEATED" | "GRADUATED";
const PASS_MARK_PRESETS = [40, 45, 50, 60];

function decisionLabel(decision: PromotionDecision) {
  switch (decision) {
    case "GRADUATED":
      return "Graduate";
    case "ON_TRIAL":
      return "On Trial";
    case "REPEATED":
      return "Repeat";
    default:
      return "Promote";
  }
}

function decisionPillClass(decision: PromotionDecision) {
  switch (decision) {
    case "GRADUATED":
      return "bg-violet-50 text-violet-700 ring-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300";
    case "ON_TRIAL":
      return "bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-300";
    case "REPEATED":
      return "bg-rose-50 text-rose-700 ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300";
    default:
      return "bg-emerald-50 text-emerald-700 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
}

export default function SchoolAdminPromotionsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"CLASSES" | "HISTORY">("CLASSES");
  const [passMarkPercent, setPassMarkPercent] = useState<number>(50);
  const [trialMarkPercent, setTrialMarkPercent] = useState<number>(40);

  // Quick-promote & undo loading flags
  const [busyClassId, setBusyClassId] = useState<string | null>(null);
  const [rollingOver, setRollingOver] = useState(false);
  const [undoingBatchId, setUndoingBatchId] = useState<string | null>(null);

  // Student Review & Override Modal state
  const [reviewClassId, setReviewClassId] = useState<string | null>(null);
  const [localDecisions, setLocalDecisions] = useState<Record<string, PromotionDecision>>({});
  const [localTargetOverrides, setLocalTargetOverrides] = useState<Record<string, string>>({});
  const [studentSearch, setStudentSearch] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<"ALL" | "MOVING" | "ON_TRIAL" | "REPEATED">("ALL");
  const [targetClassId, setTargetClassId] = useState<string>("");
  const [customTargetClassName, setCustomTargetClassName] = useState<string>("");
  const [autoCreateClass, setAutoCreateClass] = useState<boolean>(true);
  const [cloneSourceSubjects, setCloneSourceSubjects] = useState<boolean>(true);
  const [autoIssueFees, setAutoIssueFees] = useState<boolean>(true);
  const [submittingModal, setSubmittingModal] = useState(false);

  // School-Wide Rollover Modal state
  const [rolloverModalOpen, setRolloverModalOpen] = useState(false);
  const [createNextSession, setCreateNextSession] = useState(true);
  const [nextSessionName, setNextSessionName] = useState("");
  const [rolloverAutoCreate, setRolloverAutoCreate] = useState(true);
  const [rolloverAutoIssueFees, setRolloverAutoIssueFees] = useState(true);

  const {
    data: overview,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["web", "school-admin", "promotions", schoolId, passMarkPercent, trialMarkPercent],
    queryFn: () =>
      schoolAdminPortalApi.promotionsOverview(schoolId, {
        passMarkPercent,
        trialMarkPercent,
      }),
    enabled: Boolean(schoolId),
  });

  const { data: preview, isLoading: loadingPreview } = useQuery({
    queryKey: [
      "web",
      "school-admin",
      "promotion-preview",
      schoolId,
      reviewClassId,
      passMarkPercent,
      trialMarkPercent,
    ],
    queryFn: () =>
      schoolAdminPortalApi.promotionPreview(reviewClassId!, {
        schoolId,
        passMarkPercent,
        trialMarkPercent,
      }),
    enabled: Boolean(schoolId && reviewClassId),
  });

  const { data: batches = [], isLoading: loadingBatches, refetch: refetchBatches } = useQuery({
    queryKey: ["web", "school-admin", "promotion-batches", schoolId],
    queryFn: () => schoolAdminPortalApi.promotionBatches(),
    enabled: Boolean(schoolId),
  });

  useEffect(() => {
    if (!preview) return;
    const initial: Record<string, PromotionDecision> = {};
    const initialTargets: Record<string, string> = {};
    for (const st of preview.students || []) {
      initial[st.studentId] = st.suggestedDecision;
      if (st.overrideTargetClassId) {
        initialTargets[st.studentId] = st.overrideTargetClassId;
      }
    }
    setLocalDecisions(initial);
    setLocalTargetOverrides(initialTargets);
    setTargetClassId(preview.defaultTarget?.classId || "");
    setCustomTargetClassName(
      preview.defaultTarget?.classId ? "" : preview.defaultTarget?.className || "",
    );
    setCloneSourceSubjects(!preview.isStageTransition);
    setStudentSearch("");
    setDecisionFilter("ALL");
  }, [preview]);

  useEffect(() => {
    if (overview?.suggestedNextSessionName && !nextSessionName) {
      setNextSessionName(overview.suggestedNextSessionName);
    }
  }, [overview?.suggestedNextSessionName, nextSessionName]);

  const classes: any[] = useMemo(() => overview?.classes || [], [overview?.classes]);

  const eligibleRolloverClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          (c.studentCount ?? 0) > 0 &&
          !c.alreadyPromotedInSession &&
          (c.unprocessedStudentCount ?? c.studentCount ?? 0) > 0 &&
          (c.isGraduatingClass || !!c.existingTargetClass || !!c.suggestedNextClassName),
      ),
    [classes],
  );

  const alreadyPromotedCount = useMemo(
    () => classes.filter((c) => Boolean(c.alreadyPromotedInSession)).length,
    [classes],
  );

  const refreshAll = async () => {
    await Promise.all([
      refetch(),
      refetchBatches(),
      queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "students"] }),
      queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "dashboard"] }),
    ]);
  };

  const handleQuickPromoteClass = async (c: any) => {
    const classId = c.classId || c.id;
    const className = c.className || c.name;
    const studentCount = Number(c.studentCount ?? 0);
    if (studentCount === 0 || c.alreadyPromotedInSession || busyClassId) return;

    const promotedCount = Number(c.summary?.promotedCount ?? 0);
    const trialCount = Number(c.summary?.onTrialCount ?? 0);
    const graduatedCount = Number(c.summary?.graduatedCount ?? 0);
    const repeatCount = Number(c.summary?.repeatCount ?? 0);
    const movingCount = promotedCount + trialCount + graduatedCount;
    const targetLabel = c.isGraduatingClass
      ? "Graduated Alumni"
      : c.existingTargetClass?.name || c.suggestedNextClassName || "Next Class";

    const warningLine =
      movingCount === 0
        ? `\n⚠️ Notice: 0 students are marked to move — all ${repeatCount} student(s) are set to Repeat in ${className}. Click Cancel and open "Review Students" if you want to promote anyone manually.`
        : "";

    const confirmed = await confirmDialog({
      title: c.isGraduatingClass
        ? `Graduate ${className}?`
        : `Promote ${className} → ${targetLabel}?`,
      message:
        `Review summary for ${className} (${studentCount} student${studentCount === 1 ? "" : "s"}):\n` +
        `• Moving / Graduating: ${movingCount}${trialCount > 0 ? ` (${trialCount} on trial)` : ""}\n` +
        `• Repeating (stay in ${className}): ${repeatCount}` +
        warningLine +
        `\n\nPast report cards and fee balances are preserved. You can Undo within 24 hours.`,
      confirmLabel: c.isGraduatingClass
        ? "Confirm Graduation"
        : movingCount === 0
          ? "Record Decisions"
          : "Confirm Promotion",
      variant: movingCount === 0 ? "warning" : "primary",
    });
    if (!confirmed) return;

    setBusyClassId(classId);
    try {
      const res = await schoolAdminPortalApi.executeClassPromotion({
        classId,
        targetClassId: c.existingTargetClass?.id || undefined,
        targetClassName: c.suggestedNextClassName || undefined,
        sessionId: overview?.activeSession?.id,
        passMarkPercent,
        trialMarkPercent,
        autoCreateTargetClass: true,
        autoIssueNewClassFees: true,
      });
      toast.success(
        `${className} processed: ${res.promotedCount ?? 0} promoted · ${res.graduatedCount ?? 0} graduated · ${res.repeatedCount ?? 0} repeating.`,
      );
      await refreshAll();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusyClassId(null);
    }
  };

  const modalStudents: any[] = preview?.students || [];
  const filteredModalStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return modalStudents.filter((s) => {
      const d = localDecisions[s.studentId] || s.suggestedDecision;
      if (decisionFilter === "MOVING" && d === "REPEATED") return false;
      if (decisionFilter === "ON_TRIAL" && d !== "ON_TRIAL") return false;
      if (decisionFilter === "REPEATED" && d !== "REPEATED") return false;
      if (!q) return true;
      return (
        String(s.fullName || "").toLowerCase().includes(q) ||
        String(s.loginId || "").toLowerCase().includes(q)
      );
    });
  }, [modalStudents, localDecisions, decisionFilter, studentSearch]);

  const modalCounts = useMemo(() => {
    let moving = 0;
    let trial = 0;
    let repeating = 0;
    let graduating = 0;
    for (const s of modalStudents) {
      if (s.alreadyProcessedInSession) continue;
      const d = localDecisions[s.studentId] || s.suggestedDecision;
      if (d === "GRADUATED") graduating++;
      else if (d === "ON_TRIAL") {
        trial++;
        moving++;
      } else if (d === "REPEATED") repeating++;
      else moving++;
    }
    return {
      eligible: moving + graduating + repeating,
      moving,
      trial,
      repeating,
      graduating,
    };
  }, [modalStudents, localDecisions]);

  const handleConfirmModalPromotion = async () => {
    if (!preview || !reviewClassId || preview.alreadyPromotedInSession || submittingModal) return;

    const targetName = preview.sourceClass.isGraduatingClass
      ? "Graduated Alumni"
      : (preview.availableTargetClasses || []).find((t: any) => t.id === targetClassId)?.name ||
        customTargetClassName.trim() ||
        preview.defaultTarget?.className ||
        "Next Class";

    const movingTotal = modalCounts.moving + modalCounts.graduating;
    const confirmed = await confirmDialog({
      title: `Confirm Promotion for ${preview.sourceClass.name}?`,
      message:
        `Destination: ${targetName}\n` +
        `• Moving / Graduating: ${movingTotal}${modalCounts.trial > 0 ? ` (${modalCounts.trial} on trial)` : ""}\n` +
        `• Repeating: ${modalCounts.repeating}` +
        (movingTotal === 0
          ? `\n\n⚠️ 0 students will advance — everyone selected is set to Repeat.`
          : "") +
        `\n\nProceed with recording these promotion decisions?`,
      confirmLabel: preview.sourceClass.isGraduatingClass
        ? `Graduate ${modalCounts.graduating} / Repeat ${modalCounts.repeating}`
        : `Promote ${modalCounts.moving} / Repeat ${modalCounts.repeating}`,
      variant: movingTotal === 0 ? "warning" : "primary",
    });
    if (!confirmed) return;

    setSubmittingModal(true);
    try {
      const overrides = modalStudents
        .filter((s) => !s.alreadyProcessedInSession)
        .map((s) => ({
          studentId: s.studentId,
          decision: localDecisions[s.studentId] || s.suggestedDecision,
          targetClassId: localTargetOverrides[s.studentId] || undefined,
        }));

      const res = await schoolAdminPortalApi.executeClassPromotion({
        classId: reviewClassId,
        sessionId: overview?.activeSession?.id,
        targetClassId: targetClassId || undefined,
        targetClassName:
          !targetClassId && customTargetClassName.trim()
            ? customTargetClassName.trim()
            : undefined,
        passMarkPercent,
        trialMarkPercent,
        autoCreateTargetClass: autoCreateClass,
        cloneSourceSubjects,
        autoIssueNewClassFees: autoIssueFees,
        overrides,
      });
      toast.success(
        `${preview.sourceClass.name} completed: ${res.promotedCount ?? 0} promoted · ${res.graduatedCount ?? 0} graduated · ${res.repeatedCount ?? 0} repeating.`,
      );
      setReviewClassId(null);
      await refreshAll();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleConfirmSchoolRollover = async () => {
    if (eligibleRolloverClasses.length === 0 || rollingOver) return;
    const totalStudentsToProcess = eligibleRolloverClasses.reduce(
      (sum, c) => sum + Number(c.unprocessedStudentCount ?? c.studentCount ?? 0),
      0,
    );

    const confirmed = await confirmDialog({
      title: "Execute School-Wide Rollover?",
      message:
        `This will process ${totalStudentsToProcess} active student(s) across ${eligibleRolloverClasses.length} eligible class(es) from top to bottom.` +
        (createNextSession && nextSessionName.trim()
          ? `\n• Next Session "${nextSessionName.trim()}" will be created and activated.`
          : "") +
        `\n\nPast report cards & unpaid fee arrears are preserved, and a 24-hour Undo batch will be saved.`,
      confirmLabel: "Execute Rollover",
      variant: "warning",
    });
    if (!confirmed) return;

    setRollingOver(true);
    try {
      const res = await schoolAdminPortalApi.executeSchoolRollover({
        sessionId: overview?.activeSession?.id,
        passMarkPercent,
        trialMarkPercent,
        autoCreateMissingClasses: rolloverAutoCreate,
        autoIssueNewClassFees: rolloverAutoIssueFees,
        createNextSessionName:
          createNextSession && nextSessionName.trim() ? nextSessionName.trim() : undefined,
      });
      setRolloverModalOpen(false);
      toast.success(
        `School-wide rollover complete: ${res.promotedCount ?? 0} promoted · ${res.graduatedCount ?? 0} graduated · ${res.repeatedCount ?? 0} repeating.`,
      );
      await refreshAll();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRollingOver(false);
    }
  };

  const handleUndoBatch = async (b: any) => {
    if (undoingBatchId) return;
    const confirmed = await confirmDialog({
      title: "Undo Promotion Batch?",
      message: `Restore all ${b.totalProcessed ?? 0} student(s) back to their previous classes and remove untouched rollover fee invoices created by this batch?`,
      confirmLabel: "Undo Rollover",
      variant: "danger",
    });
    if (!confirmed) return;

    setUndoingBatchId(b.id);
    try {
      const res = await schoolAdminPortalApi.undoPromotionBatch(b.id);
      toast.success(
        `Batch rolled back (${res.restoredStudentsCount ?? b.totalProcessed ?? 0} student(s) restored).`,
      );
      await refreshAll();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setUndoingBatchId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Year-End Progression & Rollover"
        title="Smart Class Promotions & Rollover"
        subtitle="Inspect students in each class, override promotion decisions if needed, and execute promotions with 24-hour undo safety."
        actions={
          <button
            type="button"
            disabled={eligibleRolloverClasses.length === 0 || rollingOver}
            onClick={() => setRolloverModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <ArrowUpRight className="h-4 w-4" />
            1-Click School Rollover ({eligibleRolloverClasses.length})
          </button>
        }
      />

      {/* Quick Session & Pass-Mark Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">Active Session</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {overview?.activeSession?.name || "Current"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">Active Students</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
              {overview?.totals?.activeStudentsCount ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">Ready / Promoted</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums text-emerald-600">
              {eligibleRolloverClasses.length} / {alreadyPromotedCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">Graduated Alumni</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums text-violet-600">
              {overview?.totals?.graduatedAlumniCount ?? 0}
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
              Auto-Tagging Pass Mark
            </span>
            <span className="text-[11px] text-slate-500">
              Trial from {trialMarkPercent}% · Pass ≥ {passMarkPercent}%
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PASS_MARK_PRESETS.map((mark) => (
              <button
                key={mark}
                type="button"
                onClick={() => {
                  setPassMarkPercent(mark);
                  setTrialMarkPercent(Math.max(30, mark - 10));
                }}
                className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition-colors ${
                  passMarkPercent === mark
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                }`}
              >
                ≥ {mark}% Pass
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("CLASSES")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "CLASSES"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Classes ({classes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("HISTORY")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "HISTORY"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Rollover Batch History ({batches.length})
        </button>
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : tab === "CLASSES" ? (
        classes.length === 0 ? (
          <EmptyState
            title="No classes found"
            description="Create classes under Classes & Levels before running promotions."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
            {classes.map((c: any) => {
              const classId = c.classId || c.id;
              const className = c.className || c.name;
              const studentCount = Number(c.studentCount ?? 0);
              const alreadyPromoted = Boolean(c.alreadyPromotedInSession);
              const promotedCount = Number(c.summary?.promotedCount ?? 0);
              const trialCount = Number(c.summary?.onTrialCount ?? 0);
              const repeatCount = Number(c.summary?.repeatCount ?? 0);
              const graduatedCount = Number(c.summary?.graduatedCount ?? 0);
              const movingCount = promotedCount + trialCount + graduatedCount;
              const previewStudents: any[] = c.previewStudents || [];
              const targetLabel = c.isGraduatingClass
                ? "Graduated Alumni"
                : c.existingTargetClass?.name ||
                  (c.suggestedNextClassName
                    ? `${c.suggestedNextClassName}${c.willAutoCreateTarget ? " (Auto-create)" : ""}`
                    : "Select Target");
              const isBusy = busyClassId === classId;

              return (
                <div
                  key={classId}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-3.5 shadow-xs ${
                    alreadyPromoted
                      ? "border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/30 dark:bg-emerald-950/15"
                      : "border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {className}
                        </h3>
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <ArrowRight className="h-3 w-3 text-indigo-500 shrink-0" />
                          <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                            {targetLabel}
                          </span>
                        </p>
                      </div>
                      {alreadyPromoted ? (
                        <StatusBadge label="Promoted" tone="emerald" />
                      ) : studentCount === 0 ? (
                        <StatusBadge label="Empty" tone="slate" />
                      ) : (
                        <StatusBadge label={`${studentCount} students`} tone="indigo" />
                      )}
                    </div>

                    {/* Counts breakdown */}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        {c.isGraduatingClass ? "Graduate" : "Promote"}:{" "}
                        <strong className="text-emerald-600">
                          {c.isGraduatingClass ? graduatedCount : promotedCount}
                        </strong>
                      </span>
                      {!c.isGraduatingClass && (
                        <span>
                          Trial: <strong className="text-amber-600">{trialCount}</strong>
                        </span>
                      )}
                      <span>
                        Repeat: <strong className="text-rose-600">{repeatCount}</strong>
                      </span>
                      {(c.summary?.arrearsStudentsCount ?? 0) > 0 && (
                        <span>
                          Arrears:{" "}
                          <strong className="text-amber-700 dark:text-amber-400">
                            {c.summary.arrearsStudentsCount}
                          </strong>
                        </span>
                      )}
                    </div>

                    {/* Destination Subjects Visibility */}
                    {!c.isGraduatingClass && (
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/30 px-2.5 py-1.5 text-[11px]">
                        {c.existingTargetClass ? (
                          (c.existingTargetClass.subjectsCount ?? 0) > 0 ? (
                            <p className="text-slate-600 dark:text-slate-300 truncate">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">
                                Target subjects ({c.existingTargetClass.subjectsCount}):
                              </span>{" "}
                              {(c.existingTargetClass.subjectNames || []).slice(0, 4).join(", ")}
                              {(c.existingTargetClass.subjectsCount || 0) > 4
                                ? ` +${c.existingTargetClass.subjectsCount - 4} more`
                                : ""}
                            </p>
                          ) : (
                            <p className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Target has 0 subjects assigned yet
                            </p>
                          )
                        ) : c.willAutoCreateTarget ? (
                          <p className="text-slate-500">
                            {c.isStageTransition
                              ? "New stage class will be created (assign new subjects after rollover)"
                              : "Will auto-create class & copy source subjects"}
                          </p>
                        ) : null}
                      </div>
                    )}

                    {/* Teacher confirmation pill */}
                    {c.teacherReview && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          Confirmed by {c.teacherReview.reviewedByName} ({c.teacherReview.exceptionsCount} overrides)
                        </span>
                      </div>
                    )}

                    {/* Already promoted status banner */}
                    {alreadyPromoted && c.lastPromotionBatch && (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-0.5">
                        <p className="font-bold flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          Processed for {overview?.activeSession?.name || "this session"}
                        </p>
                        <p className="text-emerald-700/90 dark:text-emerald-300/90">
                          {c.lastPromotionBatch.promotedCount} promoted ·{" "}
                          {c.lastPromotionBatch.graduatedCount} graduated ·{" "}
                          {c.lastPromotionBatch.repeatedCount} repeating ·{" "}
                          {formatRelativeTime(c.lastPromotionBatch.executedAt)}
                        </p>
                      </div>
                    )}

                    {/* Inline student preview */}
                    {previewStudents.length > 0 && (
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-2.5 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Students in class ({studentCount})
                        </p>
                        {previewStudents.slice(0, 4).map((st: any) => (
                          <div
                            key={st.studentId}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="xs" />
                              <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                                {st.fullName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-slate-500 tabular-nums">
                                {st.annualAverage !== null ? `${st.annualAverage}%` : "Auto"}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${decisionPillClass(
                                  st.suggestedDecision,
                                )}`}
                              >
                                {decisionLabel(st.suggestedDecision)}
                              </span>
                            </div>
                          </div>
                        ))}
                        {studentCount > 4 && (
                          <button
                            type="button"
                            onClick={() => setReviewClassId(classId)}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            +{studentCount - 4} more student{studentCount - 4 === 1 ? "" : "s"} — Review all →
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Action Footer */}
                  <div className="pt-1 flex flex-col gap-2">
                    {studentCount === 0 ? (
                      <button
                        type="button"
                        disabled
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 py-2 font-bold text-slate-400 cursor-not-allowed"
                      >
                        No active students
                      </button>
                    ) : alreadyPromoted ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewClassId(classId)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Students
                        </button>
                        {c.lastPromotionBatch?.canUndo ? (
                          <button
                            type="button"
                            onClick={() => setTab("HISTORY")}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Undo
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300 cursor-not-allowed"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Promoted
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewClassId(classId)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-950/30 py-2 font-bold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Review Students
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyClassId)}
                          onClick={() => void handleQuickPromoteClass(c)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold text-white cursor-pointer disabled:opacity-50 ${
                            movingCount === 0
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                          }`}
                        >
                          {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {c.isGraduatingClass
                            ? "Graduate Class"
                            : movingCount === 0
                              ? "Record Decisions"
                              : "Promote Class"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-3 text-xs">
          {loadingBatches ? (
            <DataTableSkeleton rows={4} />
          ) : batches.length === 0 ? (
            <EmptyState
              title="No promotion batches yet"
              description="Every class promotion or school-wide rollover you confirm appears here with 24-hour undo safety."
            />
          ) : (
            batches.map((b: any) => {
              const isRolledBack = b.status === "ROLLED_BACK";
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={isRolledBack ? "ROLLED BACK" : "EXECUTED"}
                        tone={isRolledBack ? "rose" : "emerald"}
                      />
                      <StatusBadge
                        label={b.scopeType === "SCHOOL_WIDE" ? "School-Wide" : "Single Class"}
                        tone="indigo"
                      />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(b.createdAt)}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      {b.notes || `${b.fromSessionName || "Session"} → ${b.toSessionName || "Next"}`}
                    </p>
                    <p className="text-slate-500">
                      Processed: <strong>{b.totalProcessed ?? b.processedCount ?? 0}</strong> ·
                      Promoted: <strong className="text-emerald-600">{b.promotedCount ?? 0}</strong> ·
                      Graduated: <strong className="text-violet-600">{b.graduatedCount ?? 0}</strong> ·
                      Repeating: <strong className="text-rose-600">{b.repeatedCount ?? 0}</strong>
                      {b.executedBy?.fullName ? ` · By ${b.executedBy.fullName}` : ""}
                    </p>
                  </div>
                  {b.canUndo && (
                    <button
                      type="button"
                      disabled={undoingBatchId === b.id}
                      onClick={() => void handleUndoBatch(b)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2 font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {undoingBatchId === b.id ? "Undoing..." : "Undo Batch"}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================= MODAL: STUDENT REVIEW & DECISION OVERRIDES ================= */}
      <ModalDialog
        open={Boolean(reviewClassId)}
        onClose={() => setReviewClassId(null)}
        title={preview?.sourceClass?.name ? `${preview.sourceClass.name} — Student Promotion Review` : "Class Promotion Review"}
        subtitle={
          preview?.alreadyPromotedInSession
            ? "This class has already been promoted for the current session."
            : "Review each student's annual average, adjust decisions if needed, and confirm below."
        }
        maxWidthClass="max-w-3xl"
      >
        {loadingPreview || !preview ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading student roster & grades...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {preview.alreadyPromotedInSession && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="font-bold">
                    Already promoted in {overview?.activeSession?.name || "this session"}.
                    {preview.lastPromotionBatch
                      ? ` (${preview.lastPromotionBatch.promotedCount} promoted · ${preview.lastPromotionBatch.repeatedCount} repeating)`
                      : ""}
                  </span>
                </div>
                {preview.lastPromotionBatch?.canUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewClassId(null);
                      setTab("HISTORY");
                    }}
                    className="rounded-xl border border-rose-200 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                  >
                    Undo in History
                  </button>
                )}
              </div>
            )}

            {/* Target Class & Automation Settings */}
            {!preview.sourceClass.isGraduatingClass && !preview.alreadyPromotedInSession && (() => {
              const selectedTarget = targetClassId
                ? (preview.availableTargetClasses || []).find((tc: any) => tc.id === targetClassId)
                : null;
              const targetSubjectsCount = selectedTarget
                ? Number(selectedTarget.subjectsCount ?? 0)
                : targetClassId
                  ? 0
                  : Number(preview.defaultTarget?.subjectsCount ?? 0);
              const targetSubjectNames: string[] = selectedTarget
                ? selectedTarget.subjectNames || []
                : preview.defaultTarget?.subjectNames || [];
              const willCreateNew = !targetClassId && Boolean(preview.defaultTarget?.willAutoCreate);

              return (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Destination Class (Moving To)
                      </label>
                      <select
                        value={targetClassId}
                        onChange={(e) => {
                          setTargetClassId(e.target.value);
                          if (e.target.value) setCustomTargetClassName("");
                        }}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        {preview.defaultTarget?.willAutoCreate && preview.defaultTarget?.className && (
                          <option value="">
                            Auto-Create: {preview.defaultTarget.className}
                          </option>
                        )}
                        {(preview.availableTargetClasses || []).map((tc: any) => (
                          <option key={tc.id} value={tc.id}>
                            {tc.name} ({tc.subjectsCount ?? 0} subjects)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-2">
                      <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoCreateClass}
                          onChange={(e) => setAutoCreateClass(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        Auto-create target class if missing
                      </label>
                      {willCreateNew && autoCreateClass && (
                        <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cloneSourceSubjects}
                            onChange={(e) => setCloneSourceSubjects(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Copy {preview.sourceClass.name} subjects into new class
                        </label>
                      )}
                      <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoIssueFees}
                          onChange={(e) => setAutoIssueFees(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        Auto-issue new class fees (preserve arrears)
                      </label>
                    </div>
                  </div>

                  {/* Destination Class Subject Preview / Warning */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-[11px]">
                    {willCreateNew ? (
                      <p className="text-slate-600 dark:text-slate-300">
                        {cloneSourceSubjects
                          ? `New class "${preview.defaultTarget.className}" will inherit ${preview.sourceClass.name}'s subject list.`
                          : `Stage transition (${preview.sourceClass.name} → ${preview.defaultTarget.className}): subject cloning is unchecked so you can assign senior/new-stage subjects cleanly in Classes & Levels.`}
                      </p>
                    ) : targetSubjectsCount > 0 ? (
                      <div className="space-y-1">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          Subjects assigned to this destination ({targetSubjectsCount}):
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {targetSubjectNames.map((sub) => (
                            <span
                              key={sub}
                              className="rounded-md bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
                            >
                              {sub}
                            </span>
                          ))}
                          {targetSubjectsCount > targetSubjectNames.length && (
                            <span className="text-[10px] text-slate-400 self-center">
                              +{targetSubjectsCount - targetSubjectNames.length} more
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-amber-700 dark:text-amber-300 font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Destination class has 0 subjects assigned yet — assign subjects before teachers enter new scores.
                        </span>
                        <Link
                          href="/school-admin/classes"
                          className="text-indigo-600 dark:text-indigo-400 hover:underline font-bold"
                        >
                          Manage Classes & Subjects →
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Search, Filter & Quick Override Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search student name or ID..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "MOVING", label: preview.sourceClass.isGraduatingClass ? "Graduating" : "Promoting" },
                    { key: "ON_TRIAL", label: "On Trial" },
                    { key: "REPEATED", label: "Repeating" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setDecisionFilter(f.key)}
                    className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                      decisionFilter === f.key
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {!preview.alreadyPromotedInSession && modalStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, PromotionDecision> = {};
                      const pos: PromotionDecision = preview.sourceClass.isGraduatingClass
                        ? "GRADUATED"
                        : "PROMOTED";
                      for (const st of modalStudents) next[st.studentId] = pos;
                      setLocalDecisions(next);
                    }}
                    className="rounded-lg border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    {preview.sourceClass.isGraduatingClass ? "Graduate All" : "Promote All"}
                  </button>
                )}
              </div>
            </div>

            {/* Students List */}
            <div className="max-h-[45vh] overflow-y-auto space-y-2 pr-1">
              {filteredModalStudents.map((st: any) => {
                const posDecision: PromotionDecision = preview.sourceClass.isGraduatingClass
                  ? "GRADUATED"
                  : "PROMOTED";
                const decision: PromotionDecision = localDecisions[st.studentId] || st.suggestedDecision;
                const locked = Boolean(st.alreadyProcessedInSession || preview.alreadyPromotedInSession);

                return (
                  <div
                    key={st.studentId}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      decision === "REPEATED"
                        ? "border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/15"
                        : decision === "ON_TRIAL"
                          ? "border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/15"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="sm" />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {st.fullName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {st.loginId || "Student"}
                          </span>
                          {st.alreadyProcessedInSession && (
                            <StatusBadge label={`Processed: ${st.lastDecisionInSession || "Done"}`} tone="emerald" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {st.annualAverage !== null ? `Annual Avg: ${st.annualAverage}%` : "No grades recorded (Auto-pass)"}
                          {st.termBreakdown?.length > 0
                            ? ` · ${st.termBreakdown.map((t: any) => `${t.termName}: ${t.average}%`).join(" · ")}`
                            : ""}
                        </p>
                        {st.unpaidArrearsKobo > 0 && (
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            Arrears: ₦{Math.round(st.unpaidArrearsKobo / 100).toLocaleString()} (preserved safely)
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() =>
                          setLocalDecisions((prev) => ({ ...prev, [st.studentId]: posDecision }))
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          decision === posDecision
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {preview.sourceClass.isGraduatingClass ? (
                          <GraduationCap className="h-3 w-3" />
                        ) : (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        {preview.sourceClass.isGraduatingClass ? "Graduate" : "Promote"}
                      </button>

                      {!preview.sourceClass.isGraduatingClass && (
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() =>
                            setLocalDecisions((prev) => ({ ...prev, [st.studentId]: "ON_TRIAL" }))
                          }
                          className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                            decision === "ON_TRIAL"
                              ? "bg-amber-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          On Trial
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={locked}
                        onClick={() =>
                          setLocalDecisions((prev) => ({ ...prev, [st.studentId]: "REPEATED" }))
                        }
                        className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                          decision === "REPEATED"
                            ? "bg-rose-600 text-white"
                            : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Repeat
                      </button>

                      {!preview.sourceClass.isGraduatingClass &&
                        !locked &&
                        decision !== "REPEATED" &&
                        (preview.availableTargetClasses?.length || 0) > 1 && (
                          <select
                            aria-label={`Destination class for ${st.fullName}`}
                            value={localTargetOverrides[st.studentId] || ""}
                            onChange={(e) =>
                              setLocalTargetOverrides((prev) => ({
                                ...prev,
                                [st.studentId]: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <option value="">Default target</option>
                            {(preview.availableTargetClasses || []).map((tc: any) => (
                              <option key={tc.id} value={tc.id}>
                                → {tc.name}
                              </option>
                            ))}
                          </select>
                        )}
                    </div>
                  </div>
                );
              })}
              {filteredModalStudents.length === 0 && (
                <p className="py-6 text-center text-slate-500">
                  No students match your current search or filter.
                </p>
              )}
            </div>

            {/* Modal Action Footer */}
            {!preview.alreadyPromotedInSession && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong className="text-emerald-600">
                    {modalCounts.moving + modalCounts.graduating}
                  </strong>{" "}
                  moving{modalCounts.trial > 0 ? ` (${modalCounts.trial} trial)` : ""} ·{" "}
                  <strong className="text-rose-600">{modalCounts.repeating}</strong> repeating
                </div>
                <button
                  type="button"
                  disabled={submittingModal || modalCounts.eligible === 0}
                  onClick={() => void handleConfirmModalPromotion()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {submittingModal && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {preview.sourceClass.isGraduatingClass
                    ? `Confirm Graduation (${modalCounts.graduating} Graduate · ${modalCounts.repeating} Repeat)`
                    : `Confirm Promotion (${modalCounts.moving} Promote · ${modalCounts.repeating} Repeat)`}
                </button>
              </div>
            )}
          </div>
        )}
      </ModalDialog>

      {/* ================= MODAL: SCHOOL-WIDE ROLLOVER PREVIEW ================= */}
      <ModalDialog
        open={rolloverModalOpen}
        onClose={() => setRolloverModalOpen(false)}
        title="School-Wide Top-Down Rollover"
        subtitle="Moves highest eligible classes first inside one atomic transaction. Empty and already-promoted classes are skipped."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          {eligibleRolloverClasses.length === 0 ? (
            <EmptyState
              title="No classes eligible for rollover"
              description="All classes with active students have already been promoted for this session or have no destination class configured."
            />
          ) : (
            <>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {eligibleRolloverClasses.map((cls: any, idx: number) => {
                  const moving =
                    (cls.summary?.promotedCount ?? 0) +
                    (cls.summary?.onTrialCount ?? 0) +
                    (cls.summary?.graduatedCount ?? 0);
                  const rep = cls.summary?.repeatCount ?? 0;
                  return (
                    <div key={cls.classId} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <span className="font-mono text-slate-400 mr-2">{idx + 1}.</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {cls.className}
                        </span>
                        <span className="mx-1.5 text-slate-400">→</span>
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {cls.isGraduatingClass
                            ? "Graduated Alumni"
                            : cls.existingTargetClass?.name ||
                              `${cls.suggestedNextClassName} (Auto-create)`}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                        {moving} move · {rep} repeat
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rolloverAutoCreate}
                    onChange={(e) => setRolloverAutoCreate(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Auto-create missing next classes & clone subjects
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rolloverAutoIssueFees}
                    onChange={(e) => setRolloverAutoIssueFees(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Auto-issue approved new class fees (keep previous arrears)
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createNextSession}
                    onChange={(e) => setCreateNextSession(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Create & activate next Academic Session
                </label>
                {createNextSession && (
                  <input
                    type="text"
                    value={nextSessionName}
                    onChange={(e) => setNextSessionName(e.target.value)}
                    placeholder="e.g. 2026/2027"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRolloverModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={rollingOver}
                  onClick={() => void handleConfirmSchoolRollover()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {rollingOver && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Execute School Rollover ({eligibleRolloverClasses.length} Classes)
                </button>
              </div>
            </>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
