"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calendar, CheckCircle2, Lock, Plus, Unlock } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function SchoolAdminSessionsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionName, setSessionName] = useState("2026/2027 Academic Session");
  const [makeSessionCurrent, setMakeSessionCurrent] = useState(true);
  const [saving, setSaving] = useState(false);

  const [termTargetSession, setTermTargetSession] = useState<any>(null);
  const [termName, setTermName] = useState("");

  const { data: termsRes, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "terms", schoolId],
    queryFn: () => schoolAdminPortalApi.terms(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const sessions = termsRes?.sessions || [];
  const activeTerm = termsRes?.activeTerm;

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionName.trim() || !schoolId) return;
    setSaving(true);
    try {
      await schoolAdminPortalApi.createSession(schoolId, {
        name: sessionName.trim(),
        makeCurrent: makeSessionCurrent,
      });
      setSessionModalOpen(false);
      toast.success("Academic session created!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termTargetSession || !termName.trim()) return;
    setSaving(true);
    try {
      await schoolAdminPortalApi.createTerm(schoolId, termTargetSession.id, {
        name: termName.trim(),
      });
      setTermTargetSession(null);
      setTermName("");
      toast.success("Term added to session!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Academic Years, Terms & Semesters"
        title="Academic Sessions & Terms"
        subtitle={
          activeTerm
            ? `Active Period: ${activeTerm.sessionName} · ${activeTerm.name}`
            : "Create sessions, switch live terms, and close historical grade entry periods."
        }
        actions={
          <div className="flex gap-2">
            <Link
              href="/school-admin/session-stats"
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Session Analytics
            </Link>
            <button
              type="button"
              onClick={() => setSessionModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              New Session
            </button>
          </div>
        }
      />

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : (
        <div className="space-y-4">
          {sessions.map((ses: any) => (
            <div
              key={ses.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-5 w-5 text-indigo-600" />
                  <h2 className="text-base font-extrabold">{ses.name}</h2>
                  {ses.isCurrent && <StatusBadge status="CURRENT SESSION" variant="emerald" />}
                  {(ses.isClosed ||
                    ((ses.terms || []).length > 0 && (ses.terms || []).every((t: { isClosed?: boolean }) => t.isClosed))) && (
                    <StatusBadge status="CLOSED" variant="rose" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setTermTargetSession(ses)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Term
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
                {(ses.terms || []).map((term: any) => (
                  <div
                    key={term.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      term.isClosed
                        ? "border-rose-300 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20"
                        : term.isCurrent
                          ? "border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/25"
                          : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm">{term.name}</span>
                      <div className="flex gap-1">
                        {/* A closed term is never shown as LIVE; the current one reads "Current · Closed". */}
                        {term.isClosed ? (
                          <StatusBadge status={term.isCurrent ? "CURRENT · CLOSED" : "CLOSED"} variant="rose" />
                        ) : term.isCurrent ? (
                          <StatusBadge status="LIVE" variant="indigo" />
                        ) : null}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Recorded grades: <strong>{term.recordedCount ?? 0}</strong>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {!term.isCurrent && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await schoolAdminPortalApi.activateTerm(schoolId, term.id);
                              toast.success(`${term.name} activated!`);
                              await refetch();
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Set Live
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await schoolAdminPortalApi.updateTermStatus(schoolId, term.id, {
                              isClosed: !term.isClosed,
                            });
                            toast.success(
                              term.isClosed
                                ? `${term.name} reopened. Records can be changed again.`
                                : `${term.name} closed. Records are now final.`,
                            );
                            await refetch();
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        {term.isClosed ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        {term.isClosed ? "Reopen" : "Close Term"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalDialog open={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Create Academic Session">
        <form onSubmit={handleCreateSession} className="space-y-3 text-xs">
          <input
            required
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            placeholder="e.g. 2026/2027 Academic Session"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={makeSessionCurrent} onChange={(e) => setMakeSessionCurrent(e.target.checked)} />
            Make this session current immediately
          </label>
          <button type="submit" disabled={saving} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
            {saving ? "Creating..." : "Create Session"}
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(termTargetSession)} onClose={() => setTermTargetSession(null)} title={`Add Term to ${termTargetSession?.name || ""}`}>
        <form onSubmit={handleCreateTerm} className="space-y-3 text-xs">
          <input
            required
            value={termName}
            onChange={(e) => setTermName(e.target.value)}
            placeholder="e.g. Second Term / Harmattan Semester"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <button type="submit" disabled={saving} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
            {saving ? "Saving..." : "Add Term"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
