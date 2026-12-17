"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  type BulkImportJobSummary,
  schoolAdminPortalApi,
} from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { LoginSlipsPanel } from "@/components/school-admin/LoginSlipsPanel";
import { normalizeLoginSlip } from "@/lib/utils/login-slips";
import { formatRelativeTime } from "@/lib/utils/format";
import { seatUsageQueryKey } from "@/components/school-admin/SeatUsageBanner";

type OpenJobListener = (jobId: string) => void;
const openListeners = new Set<OpenJobListener>();

export function openBulkImportJob(jobId: string) {
  if (!jobId) return;
  openListeners.forEach((fn) => fn(jobId));
}

export function bulkImportJobsQueryKey(schoolId: string) {
  return ["web", "school-admin", "bulk-imports", schoolId] as const;
}

export function bulkImportJobDetailQueryKey(schoolId: string, jobId: string) {
  return ["web", "school-admin", "bulk-import", schoolId, jobId] as const;
}

function isJobActive(job: BulkImportJobSummary) {
  return job.status === "QUEUED" || job.status === "RUNNING";
}

function jobLabel(job: BulkImportJobSummary) {
  return job.kind === "STAFF" ? "Staff import" : "Student import";
}

function progressPct(job: BulkImportJobSummary) {
  if (!job.totalRows) return 0;
  return Math.min(100, Math.round((job.processedRows / job.totalRows) * 100));
}

/**
 * Header pill + dropdown + live job detail/retry modal for School Admins.
 * Lets admins see background student/staff import progress across all pages,
 * open 24h login slips, and retry failed rows.
 */
export function BulkImportJobsTracker({
  schoolId,
  schoolCode,
  schoolName,
}: {
  schoolId: string;
  schoolCode?: string;
  schoolName?: string;
}) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data } = useQuery({
    queryKey: bulkImportJobsQueryKey(schoolId),
    queryFn: () => schoolAdminPortalApi.bulkImportJobs(schoolId),
    enabled: Boolean(schoolId),
    refetchInterval: (q) => {
      const jobs = q.state.data?.jobs ?? [];
      return jobs.some(isJobActive) ? 3000 : false;
    },
  });

  useEffect(() => {
    const handler: OpenJobListener = (jobId) => {
      setMenuOpen(false);
      setOpenJobId(jobId);
      void queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(schoolId) });
    };
    openListeners.add(handler);
    return () => {
      openListeners.delete(handler);
    };
  }, [queryClient, schoolId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const jobFromUrl = new URLSearchParams(window.location.search).get("importJob");
    if (jobFromUrl) {
      setOpenJobId(jobFromUrl);
    }
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  const jobs = data?.jobs ?? [];
  const activeJobs = jobs.filter(isJobActive);
  const activeLead = activeJobs[0] ?? null;
  const recentWithFailures = jobs.filter(
    (j) => !isJobActive(j) && j.failedCount > 0,
  ).length;

  if (!jobs.length && !openJobId) return null;

  return (
    <>
      {jobs.length > 0 && (
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
              activeLead
                ? "border-indigo-300 dark:border-indigo-600/60 bg-indigo-50/90 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200"
                : recentWithFailures > 0
                  ? "border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
            title="Background bulk imports"
          >
            {activeLead ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-300" />
                <span className="hidden sm:inline">
                  Importing {activeLead.processedRows}/{activeLead.totalRows}
                </span>
                <span className="sm:hidden">
                  {activeLead.processedRows}/{activeLead.totalRows}
                </span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Imports</span>
                {recentWithFailures > 0 && (
                  <span className="rounded-full bg-amber-600 px-1.5 text-[10px] font-extrabold text-white">
                    {recentWithFailures}
                  </span>
                )}
              </>
            )}
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-2.5">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Bulk Import History
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void queryClient.invalidateQueries({
                      queryKey: bulkImportJobsQueryKey(schoolId),
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((job) => {
                  const active = isJobActive(job);
                  const pct = progressPct(job);
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setOpenJobId(job.id);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {active ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600" />
                          ) : job.status === "COMPLETED" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : job.status === "PARTIAL" ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                          )}
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {jobLabel(job)} ({job.totalRows})
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
                          <span>{formatRelativeTime(job.createdAt)}</span>
                          <ChevronRight className="h-3 w-3" />
                        </div>
                      </div>
                      {active ? (
                        <div className="space-y-1">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all"
                              style={{ width: `${Math.max(6, pct)}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {job.processedRows}/{job.totalRows} processed · {job.createdCount} created
                          </p>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {job.createdCount} created
                          </span>
                          {job.failedCount > 0 && (
                            <span className="ml-2 font-semibold text-rose-600 dark:text-rose-400">
                              · {job.failedCount} failed
                              {job.retryableCount > 0 ? ` (${job.retryableCount} retryable)` : ""}
                            </span>
                          )}
                          {job.hasSlips && (
                            <span className="ml-2 text-indigo-600 dark:text-indigo-400 font-semibold">
                              · Slips ready
                            </span>
                          )}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <BulkImportJobDetailModal
        schoolId={schoolId}
        schoolCode={schoolCode}
        schoolName={schoolName}
        jobId={openJobId}
        onClose={() => setOpenJobId(null)}
        onSelectJob={(id) => setOpenJobId(id)}
      />
    </>
  );
}

/**
 * Inline status banner placed at the top of School Admin Students / Staff pages
 * so admins always see active or recent imports and can reopen slips or retry rows.
 */
export function BulkImportInlineBanner({
  schoolId,
  kind,
}: {
  schoolId: string;
  kind: "STUDENTS" | "STAFF";
}) {
  const { data } = useQuery({
    queryKey: bulkImportJobsQueryKey(schoolId),
    queryFn: () => schoolAdminPortalApi.bulkImportJobs(schoolId),
    enabled: Boolean(schoolId),
    refetchInterval: (q) => {
      const jobs = q.state.data?.jobs ?? [];
      return jobs.some(isJobActive) ? 3000 : false;
    },
  });

  const matching = (data?.jobs ?? []).filter((j) => j.kind === kind);
  const active = matching.find(isJobActive);
  const latest = active ?? matching[0] ?? null;

  if (!latest) return null;

  const isRecent =
    active ||
    Date.now() - new Date(latest.finishedAt || latest.createdAt).getTime() < 24 * 60 * 60 * 1000;
  if (!isRecent) return null;

  const pct = progressPct(latest);

  if (active) {
    return (
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 flex-1 min-w-0">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-300 mt-0.5" />
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-indigo-900 dark:text-indigo-100">
                {jobLabel(latest)} running in background — keep working, we&apos;ll notify you when done
              </p>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                {latest.processedRows}/{latest.totalRows} ({pct}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/70 dark:bg-indigo-900/60">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.max(5, pct)}%` }}
              />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openBulkImportJob(latest.id)}
          className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 font-bold text-white cursor-pointer"
        >
          View Progress
        </button>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-3 text-xs flex flex-wrap items-center justify-between gap-3 ${
        latest.failedCount > 0
          ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25"
          : "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {latest.failedCount > 0 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        )}
        <p className="text-slate-800 dark:text-slate-100">
          <span className="font-bold">Last {jobLabel(latest).toLowerCase()}:</span>{" "}
          {latest.createdCount} created
          {latest.failedCount > 0 ? `, ${latest.failedCount} failed` : ""}
          {latest.retryableCount > 0 ? ` (${latest.retryableCount} retryable)` : ""} ·{" "}
          <span className="text-slate-500">{formatRelativeTime(latest.finishedAt || latest.createdAt)}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={() => openBulkImportJob(latest.id)}
        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
      >
        {latest.failedCount > 0 ? "Review Errors & Retry" : latest.hasSlips ? "Print Login Slips" : "View Report"}
      </button>
    </div>
  );
}

function BulkImportJobDetailModal({
  schoolId,
  schoolCode,
  schoolName,
  jobId,
  onClose,
  onSelectJob,
}: {
  schoolId: string;
  schoolCode?: string;
  schoolName?: string;
  jobId: string | null;
  onClose: () => void;
  onSelectJob: (nextJobId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [retryingMode, setRetryingMode] = useState<"RETRYABLE" | "ALL" | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: bulkImportJobDetailQueryKey(schoolId, jobId || ""),
    queryFn: () => schoolAdminPortalApi.bulkImportJobDetail(schoolId, jobId!),
    enabled: Boolean(schoolId && jobId),
    refetchInterval: (q) => {
      const st = q.state.data?.job?.status;
      return st === "QUEUED" || st === "RUNNING" ? 2500 : false;
    },
  });

  const job = data?.job;
  const failedRows = data?.failedRows ?? [];
  const active = job ? isJobActive(job) : false;

  const slips = useMemo(() => {
    if (!data?.slips?.length || !job) return [];
    const kind = job.kind === "STAFF" ? "staff" : "student";
    return data.slips.map((sl) =>
      normalizeLoginSlip(sl, { kind, schoolCode, schoolName }),
    );
  }, [data?.slips, job, schoolCode, schoolName]);

  const handleRetry = async (mode: "RETRYABLE" | "ALL") => {
    if (!job || retryingMode) return;
    setRetryingMode(mode);
    try {
      const res = await schoolAdminPortalApi.retryBulkImportJob(schoolId, job.id, mode);
      toast.success("Retry started in the background.");
      await queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(schoolId) });
      await queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) });
      if (res?.jobId) {
        onSelectJob(res.jobId);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRetryingMode(null);
    }
  };

  return (
    <ModalDialog
      open={Boolean(jobId)}
      onClose={onClose}
      title={job ? `${jobLabel(job)} status` : "Bulk import status"}
      subtitle={
        active
          ? "Running in the background — you can close this modal and keep working."
          : job
            ? `${job.totalRows} total · ${formatRelativeTime(job.createdAt)}`
            : undefined
      }
      maxWidthClass="max-w-3xl"
    >
      {isLoading || !job ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading import details...
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          {/* Status header */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {active ? (
                  <Clock className="h-4 w-4 text-indigo-600 animate-pulse" />
                ) : job.status === "COMPLETED" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : job.status === "PARTIAL" ? (
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-500" />
                )}
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  {job.status === "QUEUED"
                    ? "Queued"
                    : job.status === "RUNNING"
                      ? `Importing (${job.processedRows}/${job.totalRows})`
                      : job.status === "COMPLETED"
                        ? "Completed"
                        : job.status === "PARTIAL"
                          ? "Finished with some failed rows"
                          : "Import failed"}
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {progressPct(job)}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  job.status === "FAILED"
                    ? "bg-rose-500"
                    : job.status === "PARTIAL"
                      ? "bg-amber-500"
                      : job.status === "COMPLETED"
                        ? "bg-emerald-600"
                        : "bg-indigo-600"
                }`}
                style={{ width: `${active ? Math.max(6, progressPct(job)) : 100}%` }}
              />
            </div>

            {job.errorMessage && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {job.errorMessage}
              </p>
            )}
          </div>

          {/* Retry controls */}
          {!active && failedRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25 p-3">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {job.retryableCount > 0
                    ? `${job.retryableCount} row(s) failed due to temporary server/network errors`
                    : `${failedRows.length} row(s) failed validation or already exist`}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Only the failed rows are re-queued — already created records won&apos;t be duplicated.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {job.retryableCount > 0 && (
                  <button
                    type="button"
                    disabled={retryingMode !== null}
                    onClick={() => void handleRetry("RETRYABLE")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retryingMode === "RETRYABLE" ? "animate-spin" : ""}`} />
                    Retry {job.retryableCount} Failed
                  </button>
                )}
                {failedRows.length > job.retryableCount && (
                  <button
                    type="button"
                    disabled={retryingMode !== null}
                    onClick={() => void handleRetry("ALL")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retryingMode === "ALL" ? "animate-spin" : ""}`} />
                    Retry All ({failedRows.length})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Slips & detailed row error table */}
          <LoginSlipsPanel
            slips={slips}
            errors={failedRows.map((f) => ({
              row: f.row,
              fullName: f.label,
              matricOrAdmissionNo: f.identifier,
              error: f.retryable ? `[Retryable] ${f.error}` : f.error,
            }))}
            createdCount={job.createdCount}
            fileBase={job.kind === "STAFF" ? "staff-login-slips" : "student-login-slips"}
            title={job.kind === "STAFF" ? "Staff login slips" : "Student login slips"}
          />

          {data?.slipsExpired && job.createdCount > 0 && (
            <p className="text-[11px] text-slate-500">
              Temporary password slips expired after 24 hours. Use Reset Password on any member&apos;s row to issue a fresh slip.
            </p>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
