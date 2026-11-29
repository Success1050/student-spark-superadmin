"use client";

import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Info, Loader2 } from "lucide-react";
import { jobsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import type { AdminJobDetail } from "@/lib/types/super-admin";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { CredentialsHandoverCard } from "@/components/features/institutions/CredentialsHandoverCard";

/**
 * The server returns a job's credentials only once, so the request must not be
 * repeated by a remount (React Strict Mode) or a query invalidation. One shared
 * promise per job id, dropped when the modal closes.
 */
const revealRequests = new Map<string, Promise<AdminJobDetail>>();

function revealJob(jobId: string) {
  let req = revealRequests.get(jobId);
  if (!req) {
    req = jobsApi.getAdminJob(jobId);
    revealRequests.set(jobId, req);
  }
  return req;
}

export function JobCredentialsModal({
  jobId,
  onClose,
}: {
  jobId: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<{
    jobId: string;
    detail?: AdminJobDetail;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    revealJob(jobId)
      .then((detail) => {
        if (!active) return;
        setState({ jobId, detail });
        // The credentials are now consumed: the indicator should drop its button.
        void queryClient.invalidateQueries({ queryKey: saKeys.jobs() });
      })
      .catch((err) => {
        revealRequests.delete(jobId);
        if (active) setState({ jobId, error: extractApiError(err) });
      });
    return () => {
      active = false;
    };
  }, [jobId, queryClient]);

  const handleClose = () => {
    if (jobId) revealRequests.delete(jobId);
    setState(null);
    onClose();
  };

  const current = state && state.jobId === jobId ? state : null;
  const pack = current?.detail?.secret || null;

  return (
    <ModalDialog
      open={Boolean(jobId)}
      onClose={handleClose}
      title={pack ? `Credentials Handover · ${pack.schoolName}` : "Institution Credentials"}
      subtitle={current?.detail?.title}
      maxWidthClass="max-w-2xl"
    >
      {!current ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          Loading credentials...
        </div>
      ) : current.error ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
          {current.error}
        </div>
      ) : pack ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs font-medium text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Shown once. Copy or download it now; it can&apos;t be shown again (the admin
              also received it by email).
            </span>
          </div>
          <CredentialsHandoverCard pack={pack} onDone={handleClose} />
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs text-slate-600 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          <span>
            Already viewed. Use &apos;Reset &amp; Handover&apos; (resend credentials) on the
            institution page to issue new ones.
          </span>
        </div>
      )}
    </ModalDialog>
  );
}
