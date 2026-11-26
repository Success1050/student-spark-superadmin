"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, ShieldAlert, Trophy } from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import type { OlympiadRow } from "@/lib/types/super-admin";
import { formatDateTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

export function OlympiadsTab() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: saKeys.olympiads(),
    queryFn: () => commerceApi.listOlympiads(),
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [subjectArea, setSubjectArea] = useState("");
  const [description, setDescription] = useState("");
  const [prizePoolText, setPrizePoolText] = useState("National Scholar Trophy + 500 XP");
  const [allowIndependent, setAllowIndependent] = useState(true);
  const [targetTypes, setTargetTypes] = useState<string[]>(["UNIVERSITY", "POLYTECHNIC"]);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subjectArea.trim()) return;
    setBusy(true);
    try {
      await commerceApi.createNationalOlympiad({
        title: title.trim(),
        subjectArea: subjectArea.trim(),
        description: description.trim() || undefined,
        prizePoolText: prizePoolText.trim(),
        allowIndependentLearners: allowIndependent,
        targetInstitutionTypes: targetTypes,
        status: "REGISTRATION_OPEN",
      });
      toast.success("Official National Olympiad created (AI question bank generated).");
      setCreateOpen(false);
      setTitle("");
      setSubjectArea("");
      setDescription("");
      void queryClient.invalidateQueries({ queryKey: saKeys.olympiads() });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await commerceApi.updateOlympiadStatus(id, status);
      toast.success(`Olympiad status updated to ${status}`);
      void queryClient.invalidateQueries({ queryKey: saKeys.olympiads() });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn't load olympiads"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }
  if (isLoading) return <DataTableSkeleton rows={6} />;

  const tournaments: OlympiadRow[] = data?.tournaments || [];
  const flaggedEntries: any[] = data?.flaggedEntries || [];

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Inter-School Olympiads & Academic Quality Control
          </h3>
          <p className="text-slate-500">
            Launch official nationwide competitions and monitor live anti-cheat disqualifications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Launch National Olympiad
        </button>
      </div>

      {/* Tournaments List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          Active & Past Olympiads ({tournaments.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Olympiad</th>
                <th className="px-4 py-2.5">Host / Scope</th>
                <th className="px-4 py-2.5 text-right">Entries / Qs</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tournaments.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {t.code} · {t.subjectArea}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 min-w-[160px]">
                      {t.hostSchool && (
                        <SchoolLogo
                          logoUrl={t.hostSchool.logoUrl}
                          name={t.hostSchool.name}
                          size="xs"
                        />
                      )}
                      <p className="font-semibold">
                        {t.hostSchool?.name || "StudentSpark National HQ"}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {t.targetInstitutionTypes.length > 0
                        ? t.targetInstitutionTypes.join(", ")
                        : "All Schools"}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {t._count?.entries ?? 0} delegates · {t._count?.questions ?? 0} Qs
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={t.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(t.id, e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 font-semibold"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="REGISTRATION_OPEN">REGISTRATION_OPEN</option>
                      <option value="LIVE">LIVE</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Anti-Cheat & Disqualification Telemetry */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold flex items-center gap-2 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="h-4 w-4" />
          Anti-Cheat Strikes & Disqualifications ({flaggedEntries.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Contestant</th>
                <th className="px-4 py-2.5">Olympiad</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Tab Switches</th>
                <th className="px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {flaggedEntries.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-[180px]">
                      <UserAvatar
                        avatarUrl={entry.user?.avatarUrl}
                        name={entry.user?.fullName}
                        email={entry.user?.email}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-white">
                          {entry.user?.fullName || entry.user?.email}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-slate-400">
                          {entry.school && (
                            <SchoolLogo
                              logoUrl={entry.school.logoUrl}
                              name={entry.school.name}
                              size="xs"
                              className="!h-4 !w-4 !rounded-md !text-[7px]"
                            />
                          )}
                          <span className="truncate">{entry.school?.name || "Independent"}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {entry.tournament?.title}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge label={entry.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-rose-600 tabular-nums">
                    {entry.tabSwitchCount}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {formatDateTime(entry.updatedAt)}
                  </td>
                </tr>
              ))}
              {flaggedEntries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No anti-cheat strikes recorded across live Olympiads.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Launch Official National Olympiad"
        subtitle="Creates a SuperAdmin-hosted Olympiad with AI-generated timed questions."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold mb-1">Olympiad Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. All-Nigeria National STEM & Coding Challenge"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Subject Area *</label>
            <input
              required
              value={subjectArea}
              onChange={(e) => setSubjectArea(e.target.value)}
              placeholder="e.g. Computer Science & Engineering Math"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Prize Pool / Award</label>
            <input
              value={prizePoolText}
              onChange={(e) => setPrizePoolText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Eligible Institution Types</label>
            <div className="flex flex-wrap gap-2">
              {["UNIVERSITY", "POLYTECHNIC", "SECONDARY", "OTHER"].map((t) => {
                const on = targetTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setTargetTypes((prev) =>
                        prev.includes(t)
                          ? prev.filter((x) => x !== t)
                          : [...prev, t],
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                      on
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={allowIndependent}
              onChange={(e) => setAllowIndependent(e.target.checked)}
            />
            Allow Independent Learners to enter
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              {busy ? "Generating Olympiad..." : "Publish Olympiad"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
