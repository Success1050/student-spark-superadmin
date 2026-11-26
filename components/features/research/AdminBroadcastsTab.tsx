"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, Send } from "lucide-react";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys, useInstitutionsList } from "@/hooks/useSuperAdminQueries";
import type { AdminBroadcastRow } from "@/lib/types/super-admin";
import { formatDateTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { PaginationBar } from "@/components/ui/DataState";

export function AdminBroadcastsTab() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"NORMAL" | "IMPORTANT" | "URGENT">(
    "NORMAL",
  );
  const [targetScope, setTargetScope] = useState<
    "ALL_ADMINS" | "TERTIARY_ADMINS" | "NON_TERTIARY_ADMINS" | "SPECIFIC_SCHOOLS"
  >("ALL_ADMINS");
  const [targetSchoolIds, setTargetSchoolIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<string[]>(["IN_APP", "PUSH", "EMAIL"]);
  const [sending, setSending] = useState(false);

  const { data: historyData } = useQuery({
    queryKey: saKeys.broadcasts(page),
    queryFn: () => commsApi.listBroadcasts(page, 20),
  });
  const historyTargetsSchools = (historyData?.data || []).some(
    (b: AdminBroadcastRow) => (b.targetSchoolIds || []).length > 0,
  );
  // Loaded for the school picker, and to show targeted schools' logos in history.
  const { data: schoolsData } = useInstitutionsList(
    { page: 1, limit: 100 },
    targetScope === "SPECIFIC_SCHOOLS" || historyTargetsSchools,
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    if (targetScope === "SPECIFIC_SCHOOLS" && targetSchoolIds.length === 0) {
      toast.error("Select at least one target school.");
      return;
    }

    setSending(true);
    try {
      const res = await commsApi.sendBroadcast({
        subject: subject.trim(),
        body: body.trim(),
        priority,
        targetScope,
        targetSchoolIds:
          targetScope === "SPECIFIC_SCHOOLS" ? targetSchoolIds : undefined,
        channels,
      });
      toast.success(res.message);
      setSubject("");
      setBody("");
      setTargetSchoolIds([]);
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 text-xs">
      {/* Compose Broadcast */}
      <form
        onSubmit={handleSend}
        className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit"
      >
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
          <Mail className="h-4 w-4 text-indigo-500" />
          Dispatch Directive to Institution Admins
        </div>

        <div>
          <label className="block font-semibold mb-1">Subject Line *</label>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. National Science Olympiad Registration Open"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="NORMAL">Normal</option>
              <option value="IMPORTANT">Important</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Target Admins</label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="ALL_ADMINS">All School Admins</option>
              <option value="TERTIARY_ADMINS">Tertiary Admins Only</option>
              <option value="NON_TERTIARY_ADMINS">Non-Tertiary Admins</option>
              <option value="SPECIFIC_SCHOOLS">Specific Schools</option>
            </select>
          </div>
        </div>

        {targetScope === "SPECIFIC_SCHOOLS" && (
          <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {(schoolsData?.data || []).map((s: any) => (
              <label
                key={s.id}
                className="flex items-center gap-2 px-3 py-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={targetSchoolIds.includes(s.id)}
                  onChange={() =>
                    setTargetSchoolIds((prev) =>
                      prev.includes(s.id)
                        ? prev.filter((id) => id !== s.id)
                        : [...prev, s.id],
                    )
                  }
                />
                <SchoolLogo logoUrl={s.logoUrl} name={s.name} size="xs" />
                <span className="font-medium truncate">{s.name}</span>
              </label>
            ))}
          </div>
        )}

        <div>
          <label className="block font-semibold mb-1">Message Body *</label>
          <textarea
            required
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write directive or announcement for institution administrators..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-3">
          {["IN_APP", "PUSH", "EMAIL"].map((ch) => (
            <label
              key={ch}
              className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
            >
              <input
                type="checkbox"
                checked={channels.includes(ch)}
                onChange={() =>
                  setChannels((prev) =>
                    prev.includes(ch)
                      ? prev.filter((x) => x !== ch)
                      : [...prev, ch],
                  )
                }
              />
              {ch}
            </label>
          ))}
        </div>

        <button
          type="submit"
          disabled={sending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          {sending ? "Dispatching Broadcast..." : "Send Official Broadcast"}
        </button>
      </form>

      {/* Sent History */}
      <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden h-fit">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold text-sm text-slate-900 dark:text-white">
          Broadcast Dispatch History
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {(historyData?.data || []).map((b: AdminBroadcastRow) => (
            <div key={b.id} className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge label={b.priority} />
                  <span className="font-bold text-slate-900 dark:text-white">
                    {b.subject}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {formatDateTime(b.createdAt)}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {b.body}
              </p>
              {b.sender && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <UserAvatar
                    avatarUrl={b.sender.avatarUrl}
                    name={b.sender.fullName}
                    email={b.sender.email}
                    size="xs"
                  />
                  <span className="truncate">
                    Sent by {b.sender.fullName || b.sender.email}
                  </span>
                </div>
              )}
              {b.targetSchoolIds?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {b.targetSchoolIds.map((sid) => {
                    const sch = (schoolsData?.data || []).find((x: any) => x.id === sid);
                    if (!sch) return null;
                    return (
                      <span
                        key={sid}
                        className="inline-flex max-w-full items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 py-0.5 pl-0.5 pr-2 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <SchoolLogo
                          logoUrl={sch.logoUrl}
                          name={sch.name}
                          size="xs"
                          className="!h-4 !w-4 !rounded-full !text-[7px]"
                        />
                        <span className="truncate">{sch.name}</span>
                      </span>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-slate-400">
                Target: <strong>{b.targetScope.replace(/_/g, " ")}</strong> ·{" "}
                Delivered to <strong>{b.recipientCount} admin(s)</strong> via{" "}
                {b.deliveredChannels.join(", ")}
              </p>
            </div>
          ))}
          {(historyData?.data || []).length === 0 && (
            <p className="py-12 text-center text-slate-500">
              No broadcasts dispatched yet.
            </p>
          )}
        </div>
        {historyData?.pagination && (
          <PaginationBar
            page={historyData.pagination.page}
            totalPages={historyData.pagination.totalPages}
            total={historyData.pagination.total}
            onPageChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
