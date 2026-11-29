"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { saKeys, useAdminJobs } from "@/hooks/useSuperAdminQueries";
import type { AdminJob } from "@/lib/types/super-admin";

/**
 * Jobs started from this tab (onboarding form, research trigger). A job that fails
 * fast can finish before a poll ever sees it RUNNING; watching it by id still
 * gets its completion toast.
 */
const watchedJobIds = new Set<string>();

export function trackBackgroundJob(jobId?: string | null) {
  if (jobId) watchedJobIds.add(jobId);
}

/** Query prefixes to refresh once a job of a given type finishes. */
const INVALIDATE_ON_FINISH: Record<AdminJob["type"], readonly (readonly string[])[]> = {
  ONBOARD_INSTITUTION: [
    ["sa", "institutions"],
    ["sa", "dashboard"],
  ],
  AI_RESEARCH: [
    ["sa", "comms"],
    ["sa", "dashboard"],
  ],
};

/**
 * Watches the operator's background jobs and toasts when one that was RUNNING
 * finishes. Mounted once, by the console shell.
 */
export function useBackgroundJobNotifications({
  enabled,
  onViewCredentials,
}: {
  enabled: boolean;
  onViewCredentials: (jobId: string) => void;
}) {
  const queryClient = useQueryClient();
  const { data } = useAdminJobs(enabled);
  const runningRef = useRef<Set<string>>(new Set());
  const notifiedRef = useRef<Set<string>>(new Set());
  const onViewRef = useRef(onViewCredentials);

  useEffect(() => {
    onViewRef.current = onViewCredentials;
  }, [onViewCredentials]);

  useEffect(() => {
    if (!data?.jobs) return;
    const nextRunning = new Set<string>();

    for (const job of data.jobs) {
      if (job.status === "RUNNING") {
        nextRunning.add(job.id);
        continue;
      }
      const wasTracked = runningRef.current.has(job.id) || watchedJobIds.has(job.id);
      if (!wasTracked || notifiedRef.current.has(job.id)) continue;
      notifiedRef.current.add(job.id);
      watchedJobIds.delete(job.id);

      if (job.status === "DONE") {
        const canView = job.type === "ONBOARD_INSTITUTION" && job.hasSecret;
        toast.success(job.title, {
          description: job.summary || undefined,
          duration: canView ? 20_000 : undefined,
          action: canView
            ? { label: "View credentials", onClick: () => onViewRef.current(job.id) }
            : undefined,
        });
      } else {
        toast.error(job.title, {
          description: job.error || "The task failed.",
          duration: 12_000,
        });
      }

      for (const queryKey of INVALIDATE_ON_FINISH[job.type] || []) {
        void queryClient.invalidateQueries({ queryKey: [...queryKey] });
      }
    }

    runningRef.current = nextRunning;
  }, [data, queryClient]);
}

/** Ask the jobs list to refresh now (e.g. right after starting a job). */
export function refreshAdminJobs(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: saKeys.jobs() });
}
