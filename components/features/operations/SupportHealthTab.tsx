"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  LifeBuoy,
  XCircle,
} from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import type { WelfareTicketRow } from "@/lib/types/super-admin";
import { formatDateTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

export function SupportHealthTab() {
  const queryClient = useQueryClient();
  const [ticketStatus, setTicketStatus] = useState("ALL");
  const [resolveTarget, setResolveTarget] = useState<WelfareTicketRow | null>(
    null,
  );
  const [nextStatus, setNextStatus] = useState("RESOLVED");
  const [resolutionNote, setResolutionNote] = useState("");
  const [busy, setBusy] = useState(false);

  const {
    data: healthData,
    isLoading: healthLoading,
    isError: healthIsError,
    error: healthError,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: saKeys.health(),
    queryFn: () => commerceApi.getSystemHealth(),
  });

  const {
    data: welfareData,
    isLoading: welfareLoading,
    isError: welfareIsError,
    error: welfareError,
    refetch: refetchWelfare,
  } = useQuery({
    queryKey: saKeys.welfare({ status: ticketStatus }),
    queryFn: () =>
      commerceApi.listWelfareTickets({
        status: ticketStatus !== "ALL" ? ticketStatus : undefined,
      }),
  });

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setBusy(true);
    try {
      await commerceApi.resolveWelfareTicket(resolveTarget.id, {
        status: nextStatus,
        resolutionNote: resolutionNote.trim(),
      });
      toast.success("Welfare escalation updated and reporter notified.");
      setResolveTarget(null);
      setResolutionNote("");
      void queryClient.invalidateQueries({ queryKey: ["sa", "commerce"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  if (healthIsError && !healthData) {
    return (
      <ErrorState
        title="Couldn't load system health"
        error={healthError}
        onRetry={() => void refetchHealth()}
      />
    );
  }
  if (healthLoading) return <DataTableSkeleton rows={6} />;

  const h = healthData?.health;

  return (
    <div className="space-y-6 text-xs">
      {/* Live System Telemetry */}
      {h && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-500" />
                Database & API Health
              </span>
              <StatusBadge label={h.status} />
            </div>
            <p className="text-slate-500">
              PostgreSQL Query Latency:{" "}
              <strong className="text-slate-900 dark:text-white tabular-nums">
                {h.dbLatencyMs} ms
              </strong>
            </p>
            <p className="text-slate-500">
              API Process Uptime:{" "}
              <strong className="tabular-nums">
                {Math.floor(h.uptimeSeconds / 60)}m {h.uptimeSeconds % 60}s
              </strong>{" "}
              · Heap {h.memoryMb.heapUsed}/{h.memoryMb.heapTotal} MB
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-indigo-500" />
              Active AI & Content Stores
            </div>
            <p className="text-slate-500">
              AI Provider: <strong>{h.activeAi.provider}</strong> (
              <span className="font-mono">{h.activeAi.researchModel}</span>)
            </p>
            <p className="text-slate-500 tabular-nums">
              {h.tableCounts.schools} Schools · {h.tableCounts.users} Users ·{" "}
              {h.tableCounts.curatedOpportunities} Opps ·{" "}
              {h.tableCounts.marketplaceBooks} Books
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-500" />
              Integration Connectivity
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {[
                { name: "OpenAI API", ok: h.integrations.openaiConfigured },
                { name: "Gemini API", ok: h.integrations.geminiConfigured },
                { name: "Paystack", ok: h.integrations.paystackConfigured },
                { name: "Cloudinary", ok: h.integrations.cloudinaryConfigured },
                { name: "SMTP Email", ok: h.integrations.smtpConfigured },
              ].map((item) => (
                <div key={item.name} className="flex items-center gap-1.5">
                  {item.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span
                    className={
                      item.ok
                        ? "font-semibold text-slate-800 dark:text-slate-200"
                        : "text-slate-400"
                    }
                  >
                    {item.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUG Welfare & Escalations Queue */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <LifeBuoy className="h-4 w-4 text-rose-500" />
            SUG & Student Welfare Escalations
          </div>

          <div className="flex gap-1.5">
            {["ALL", "OPEN", "IN_REVIEW", "RESOLVED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTicketStatus(st)}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  ticketStatus === st
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {st.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </div>

        {welfareIsError && !welfareData ? (
            <ErrorState
              title="Couldn't load welfare tickets"
              error={welfareError}
              onRetry={() => void refetchWelfare()}
            />
          ) : welfareLoading ? (
          <DataTableSkeleton rows={4} />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(welfareData?.data || []).map((t: WelfareTicketRow) => (
              <div
                key={t.id}
                className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5"
              >
                <div className="max-w-2xl space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge label={t.status} />
                    <StatusBadge label={t.category} tone="indigo" />
                    <span className="font-bold text-slate-900 dark:text-white">
                      {t.title}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {t.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                    <SchoolLogo
                      logoUrl={t.school?.logoUrl}
                      name={t.school?.name || "Institution"}
                      size="xs"
                      className="!h-5 !w-5 !rounded-md !text-[8px]"
                    />
                    <span>{t.school?.name || "Institution"}</span>
                    <span>· Reported by</span>
                    <UserAvatar
                      avatarUrl={t.reporter?.avatarUrl}
                      name={t.reporter?.fullName}
                      email={t.reporter?.email}
                      size="xs"
                      className="!h-5 !w-5 !text-[8px]"
                    />
                    <span>{t.reporter?.fullName || t.reporter?.email}</span>
                    <span>· {formatDateTime(t.createdAt)}</span>
                  </div>
                  {t.resolutionNote && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Resolution: {t.resolutionNote}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setResolveTarget(t);
                    setNextStatus(
                      t.status === "RESOLVED" ? "RESOLVED" : "RESOLVED",
                    );
                    setResolutionNote(t.resolutionNote || "");
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Update / Resolve
                </button>
              </div>
            ))}
            {(welfareData?.data || []).length === 0 && (
              <p className="px-5 py-10 text-center text-slate-500">
                No welfare tickets found for this status.
              </p>
            )}
          </div>
        )}
      </div>

      <ModalDialog
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title={`Resolve Welfare Ticket`}
        subtitle={resolveTarget?.title}
      >
        <form onSubmit={handleResolve} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Status</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            >
              <option value="OPEN">OPEN</option>
              <option value="IN_REVIEW">IN_REVIEW</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Resolution Note *</label>
            <textarea
              required
              rows={3}
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveTarget(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              Save Update
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
