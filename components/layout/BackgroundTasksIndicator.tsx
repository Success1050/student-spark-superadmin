"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, KeyRound, ListChecks, Loader2, XCircle } from "lucide-react";
import { useAdminJobs } from "@/hooks/useSuperAdminQueries";
import type { AdminJob } from "@/lib/types/super-admin";
import { cn, formatRelativeTime } from "@/lib/utils/format";

function JobStatusIcon({ status }: { status: AdminJob["status"] }) {
  if (status === "RUNNING") {
    return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />;
  }
  if (status === "DONE") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />;
  }
  return <XCircle className="h-4 w-4 shrink-0 text-rose-500" />;
}

/** Header pill listing the operator's background tasks (onboarding, AI research). */
export function BackgroundTasksIndicator({
  onViewCredentials,
}: {
  onViewCredentials: (jobId: string) => void;
}) {
  const { data, isLoading, isError } = useAdminJobs();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const jobs = data?.jobs || [];
  const running = data?.running || 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={running > 0 ? `${running} task${running === 1 ? "" : "s"} running` : "Background tasks"}
        title="Background tasks"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer",
          running > 0
            ? "border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1.5 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20"
            : "border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800",
        )}
      >
        {running > 0 ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span className="tabular-nums">
              {running}
              <span className="hidden sm:inline"> task{running === 1 ? "" : "s"} running</span>
            </span>
          </>
        ) : (
          <ListChecks className="h-4 w-4" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Background tasks"
          className="fixed inset-x-4 top-16 z-40 mt-1 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 px-4 py-2.5">
            <p className="text-xs font-bold text-slate-900 dark:text-white">Background tasks</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Last 24 hours</p>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            {isLoading ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading tasks...</p>
            ) : isError && jobs.length === 0 ? (
              <p className="py-6 text-center text-xs text-rose-500">Could not load tasks.</p>
            ) : jobs.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No background tasks yet. Onboarding and AI research runs show up here.
              </p>
            ) : (
              <ul className="space-y-1">
                {jobs.map((job) => {
                  const detail = job.status === "FAILED" ? job.error : job.summary;
                  const canView =
                    job.status === "DONE" && job.type === "ONBOARD_INSTITUTION" && job.hasSecret;
                  return (
                    <li
                      key={job.id}
                      className="flex items-start gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <span className="mt-0.5">
                        <JobStatusIcon status={job.status} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {job.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {formatRelativeTime(job.finishedAt || job.createdAt)}
                          </span>
                        </div>
                        {job.status === "RUNNING" ? (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">In progress...</p>
                        ) : (
                          detail && (
                            <p
                              className={cn(
                                "mt-0.5 line-clamp-3 text-[11px] break-words",
                                job.status === "FAILED"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-slate-500 dark:text-slate-400",
                              )}
                            >
                              {detail}
                            </p>
                          )
                        )}
                        {canView && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              onViewCredentials(job.id);
                            }}
                            className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            View credentials
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
