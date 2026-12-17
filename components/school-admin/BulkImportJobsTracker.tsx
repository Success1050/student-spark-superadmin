"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Loader2,
  Pencil,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  type BulkImportFailedRow,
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
 * Refreshes the Students / Staff list (and seat usage) once a polled job moves from
 * QUEUED/RUNNING to a final status, so new accounts appear without a manual reload.
 */
function useRefreshListsOnFinish(schoolId: string, jobs: BulkImportJobSummary[]) {
  const queryClient = useQueryClient();
  const lastStatus = useRef<Map<string, BulkImportJobSummary["status"]>>(new Map());
  useEffect(() => {
    for (const job of jobs) {
      const prev = lastStatus.current.get(job.id);
      lastStatus.current.set(job.id, job.status);
      if (!prev || isJobActive(job) || (prev !== "QUEUED" && prev !== "RUNNING")) continue;
      const listKey = job.kind === "STAFF" ? "staff" : "students";
      void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", listKey, schoolId] });
      void queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) });
    }
  }, [jobs, queryClient, schoolId]);
}

/**
 * Opens the job named by `?importJob=` (notification deep links). Reads it with
 * useSearchParams so a same-page navigation still opens it; isolated so the Suspense
 * boundary useSearchParams needs doesn't wrap the whole header.
 */
function ImportJobUrlWatcher({ onJob }: { onJob: (jobId: string) => void }) {
  const searchParams = useSearchParams();
  const jobFromUrl = searchParams.get("importJob");
  useEffect(() => {
    if (jobFromUrl) onJob(jobFromUrl);
  }, [jobFromUrl, onJob]);
  return null;
}

/**
 * Header pill + dropdown + live job detail/retry modal for School Admins.
 * Lets admins see background student/staff import progress across all pages,
 * open login slips (kept 7 days), and retry failed rows.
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
  const router = useRouter();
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

  const openFromUrl = useCallback((id: string) => {
    setMenuOpen(false);
    setOpenJobId(id);
  }, []);

  /** Closes the modal and drops `?importJob=` so a refresh doesn't reopen it. */
  const closeJob = () => {
    setOpenJobId(null);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has("importJob")) return;
    params.delete("importJob");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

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

  const jobs = useMemo(() => data?.jobs ?? [], [data?.jobs]);
  useRefreshListsOnFinish(schoolId, jobs);
  const activeJobs = jobs.filter(isJobActive);
  const activeLead = activeJobs[0] ?? null;
  const recentWithFailures = jobs.filter(
    (j) => !isJobActive(j) && j.failedCount > 0,
  ).length;

  const urlWatcher = (
    <Suspense fallback={null}>
      <ImportJobUrlWatcher onJob={openFromUrl} />
    </Suspense>
  );

  if (!jobs.length && !openJobId) return urlWatcher;

  return (
    <>
      {urlWatcher}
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
        onClose={closeJob}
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

const FIELD_LABELS: Record<string, string> = {
  fullName: "Full name",
  matricOrAdmissionNo: "Admission no.",
  staffId: "Staff ID",
  className: "Class",
  departmentName: "Department",
  departmentCode: "Department",
  email: "Email",
  phoneNumber: "Phone",
  title: "Title",
  gender: "Gender",
  employmentType: "Employment type",
  guardianName: "Guardian name",
  guardianRelationship: "Relationship",
  guardianPhone: "Guardian phone",
  guardianEmail: "Guardian email",
  age: "Age",
};

/** Keys never shown as inputs: bookkeeping or mirrored from another field. */
const HIDDEN_FIELDS = new Set(["sourceRow", "level", "classId", "departmentId"]);

function editableFields(data: Record<string, unknown>): string[] {
  return Object.keys(data).filter(
    (k) =>
      !HIDDEN_FIELDS.has(k) &&
      (data[k] === null || data[k] === undefined || ["string", "number"].includes(typeof data[k])),
  );
}

/** The row as submitted, or null for legacy jobs that didn't store it. */
function submittedRow(f: BulkImportFailedRow): Record<string, unknown> | null {
  const d = f.data ?? f.rowData;
  return d && typeof d === "object" ? d : null;
}

/** Base object for editing: the submitted row, or just name + ID for legacy jobs. */
function editBase(f: BulkImportFailedRow, kind: BulkImportJobSummary["kind"]): Record<string, unknown> {
  const d = submittedRow(f);
  if (d) return d;
  return kind === "STAFF"
    ? { fullName: f.label || "", staffId: f.identifier || "" }
    : { fullName: f.label || "", matricOrAdmissionNo: f.identifier || "" };
}

/** Inline editor for one failed row; `value` holds only the fields the admin changed. */
function FailedRowEditor({
  failed,
  kind,
  value,
  onChange,
}: {
  failed: BulkImportFailedRow;
  kind: BulkImportJobSummary["kind"];
  value: Record<string, string> | undefined;
  onChange: (next: Record<string, string> | undefined) => void;
}) {
  const legacy = !submittedRow(failed);
  const data = editBase(failed, kind);
  const fields = editableFields(data);
  return (
    <div className="space-y-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold text-slate-900 dark:text-white">
          Row {failed.row} · {failed.label}
        </p>
        {value && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer"
          >
            Undo changes
          </button>
        )}
      </div>
      <p className="text-[11px] text-rose-700 dark:text-rose-300">{failed.error}</p>
      {legacy && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">
          This older import didn&apos;t keep the full row, so only name and ID can be corrected here. Other
          columns will be empty on retry.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {fields.map((key) => (
          <label key={key} className="space-y-0.5">
            <span className="text-[10px] font-bold uppercase text-slate-500">
              {FIELD_LABELS[key] || key}
            </span>
            <input
              value={value?.[key] ?? String(data[key] ?? "")}
              onChange={(e) => onChange({ ...(value || {}), [key]: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
            />
          </label>
        ))}
      </div>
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
  const [retryingMode, setRetryingMode] = useState<"RETRYABLE" | "ALL" | "EDITED" | null>(null);
  const [editing, setEditing] = useState(false);
  /** Changed fields per failed row number. */
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({});

  // Reset the editor when another job is opened (state adjusted during render, not in an effect).
  const [editorJobId, setEditorJobId] = useState(jobId);
  if (editorJobId !== jobId) {
    setEditorJobId(jobId);
    setEditing(false);
    setEdits({});
  }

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
  const failedRows = useMemo(() => data?.failedRows ?? [], [data?.failedRows]);
  const active = job ? isJobActive(job) : false;
  const retryJobId = data?.retryJobId || null;
  const editableRows = failedRows;
  const editedCount = Object.keys(edits).length;
  const jobAsList = useMemo(() => (job ? [job] : []), [job]);
  useRefreshListsOnFinish(schoolId, jobAsList);

  const slips = useMemo(() => {
    if (!data?.slips?.length || !job) return [];
    const kind = job.kind === "STAFF" ? "staff" : "student";
    return data.slips.map((sl) =>
      normalizeLoginSlip(sl, { kind, schoolCode, schoolName }),
    );
  }, [data?.slips, job, schoolCode, schoolName]);

  const handleRetry = async (mode: "RETRYABLE" | "ALL" | "EDITED") => {
    if (!job || retryingMode) return;
    setRetryingMode(mode);
    try {
      const corrected =
        mode === "EDITED"
          ? failedRows
              .filter((f) => edits[f.row])
              .map((f) => {
                // Send the whole edited row back; the server replaces that row's data with it.
                const next: Record<string, unknown> = { ...editBase(f, job.kind), ...edits[f.row] };
                // `level` mirrors the class name on student rows.
                if ("className" in edits[f.row] && "level" in next) next.level = next.className;
                return { row: f.row, data: next };
              })
          : undefined;
      const res = await schoolAdminPortalApi.retryBulkImportJob(
        schoolId,
        job.id,
        mode === "ALL" ? "ALL" : "RETRYABLE",
        corrected,
      );
      setEditing(false);
      setEdits({});
      toast.success("Retry started in the background.");
      await queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(schoolId) });
      await queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) });
      if (res?.jobId) {
        onSelectJob(res.jobId);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
      // A 409 means it was already retried elsewhere: refetch so "view retry job" shows.
      void queryClient.invalidateQueries({ queryKey: bulkImportJobDetailQueryKey(schoolId, job.id) });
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

          {/* Already retried: the failed rows live on in the retry job */}
          {!active && retryJobId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                These failed rows were already retried.
              </p>
              <button
                type="button"
                onClick={() => onSelectJob(retryJobId)}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 font-bold text-white cursor-pointer"
              >
                Retried → view retry job
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Retry controls */}
          {!active && !retryJobId && failedRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25 p-3">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {job.retryableCount > 0
                    ? `${job.retryableCount} row(s) failed due to temporary server/network errors`
                    : `${failedRows.length} row(s) failed validation or already exist`}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Only failed rows are re-queued. If an account already exists, it&apos;s skipped instead of
                  created again. Rows can be retried once.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {editableRows.length > 0 && (
                  <button
                    type="button"
                    disabled={retryingMode !== null}
                    onClick={() => setEditing((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {editing ? "Hide editor" : "Edit failed rows"}
                  </button>
                )}
                {editedCount > 0 && (
                  <button
                    type="button"
                    disabled={retryingMode !== null}
                    onClick={() => void handleRetry("EDITED")}
                    title={
                      job.retryableCount > 0
                        ? "Retries your corrected rows, plus rows that failed from temporary errors."
                        : "Retries your corrected rows."
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retryingMode === "EDITED" ? "animate-spin" : ""}`} />
                    Retry edited ({editedCount})
                  </button>
                )}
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

          {/* Inline correction of failed rows */}
          {!active && !retryJobId && editing && editableRows.length > 0 && (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
              {editableRows.map((f) => (
                <FailedRowEditor
                  key={f.row}
                  failed={f}
                  kind={job.kind}
                  value={edits[f.row]}
                  onChange={(next) =>
                    setEdits((prev) => {
                      const copy = { ...prev };
                      if (next) copy[f.row] = next;
                      else delete copy[f.row];
                      return copy;
                    })
                  }
                />
              ))}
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
              Temporary password slips expired after 7 days. Use Reset Password on any member&apos;s row to issue a fresh slip.
            </p>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
