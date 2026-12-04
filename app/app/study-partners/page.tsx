"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Loader2, Send, UserMinus, Users, X } from "lucide-react";
import { formatMinutes, PartnerUser, PartnerWeek, studyHubApi } from "@/lib/api/study-hub.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { EmptyState } from "@/components/ui/DataState";
import { featureGatesApi, gateHint } from "@/lib/api/feature-gates.api";

export default function StudyPartnersPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["web", "study-hub", "partners"],
    queryFn: () => studyHubApi.partners(),
    // While an invite is waiting, check now and then so "Waiting for them" turns into the partner card
    // even if the live notification is missed.
    refetchInterval: (q) => ((q.state.data?.outgoing?.length || 0) > 0 ? 20_000 : false),
    refetchOnWindowFocus: true,
  });
  const { data: gates } = useQuery({
    queryKey: ["web", "gates", "partner_invite"],
    queryFn: () => featureGatesApi.status(["partner_invite"]),
    staleTime: 30_000,
  });
  const inviteHint = gateHint(gates?.partner_invite, "invite");
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const full = Boolean(data && data.partners.length >= data.maxPartners);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["web", "study-hub", "partners"] });

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = identifier.trim();
    if (v.length < 3) return toast.error("Enter their email, login ID or username.");
    setBusy("invite");
    try {
      const res = await studyHubApi.invite(v);
      toast.success(res.message || "Invite sent.");
      setIdentifier("");
      refresh();
      void qc.invalidateQueries({ queryKey: ["web", "gates", "partner_invite"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy(null);
    }
  };

  const act = async (id: string, fn: () => Promise<unknown>, success: string, confirmText?: string) => {
    if (
      confirmText &&
      !(await confirmDialog({
        title: "Confirm Action",
        message: confirmText,
        confirmLabel: "Continue",
        variant: "danger",
      }))
    ) {
      return;
    }
    setBusy(id);
    try {
      await fn();
      toast.success(success);
      refresh();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/app"
        eyebrow="Accountability"
        title="Study Partners"
        subtitle="Invite friends and compare your week side by side. Partners see only weekly totals: focus time, drills, quizzes and average readiness. Never notes or answers."
      />

      <form onSubmit={invite} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs space-y-3">
        <p className="text-sm font-extrabold">Invite a friend</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            disabled={full}
            placeholder="Email, login ID or @username"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <button
            type="submit"
            disabled={busy === "invite" || full || !identifier.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {busy === "invite" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Send invite
          </button>
        </div>
        {full ? (
          <p className="text-slate-500">You have the maximum of {data?.maxPartners} partners.</p>
        ) : inviteHint ? (
          <p className="text-slate-500">{inviteHint}</p>
        ) : null}
      </form>

      {isLoading && !data ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
          Loading your partners...
        </div>
      ) : isError && !data ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-6 text-center text-xs">
          <p className="font-bold text-rose-700">{extractWebApiError(error)}</p>
          <button type="button" onClick={() => void refetch()} className="mt-2 font-bold text-indigo-600 cursor-pointer">
            Try again
          </button>
        </div>
      ) : data ? (
        <>
          {data.incoming.length > 0 && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/5 p-5 text-xs space-y-2">
              <p className="text-sm font-extrabold">Invites for you</p>
              {data.incoming.map((r) => (
                <div key={r.partnerId} className="flex items-center gap-3">
                  <UserAvatar avatarUrl={r.user.avatarUrl} name={r.user.name} size="sm" />
                  <span className="flex-1 truncate font-bold">{r.user.name}</span>
                  <button
                    type="button"
                    disabled={busy === r.partnerId}
                    onClick={() => void act(r.partnerId, () => studyHubApi.accept(r.partnerId), "You are now study partners.")}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy === r.partnerId}
                    onClick={() => void act(r.partnerId, () => studyHubApi.remove(r.partnerId), "Invite declined.")}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              ))}
            </div>
          )}

          {data.partners.length === 0 ? (
            <EmptyState icon={Users} title="No partners yet" description="Invite a classmate. Once they accept, you will see how your weeks compare." />
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-extrabold">This week</p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.partners.map((p) => (
                  <ComparisonCard
                    key={p.partnerId}
                    partner={p.user}
                    me={data.me}
                    them={p.week}
                    busy={busy === p.partnerId}
                    onRemove={() =>
                      void act(
                        p.partnerId,
                        () => studyHubApi.remove(p.partnerId),
                        "Partnership ended.",
                        `End your partnership with ${p.user.name}? You will both stop seeing each other's weekly totals. You can invite them again later.`,
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {data.outgoing.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs space-y-2">
              <p className="text-sm font-extrabold">Waiting for them</p>
              {data.outgoing.map((r) => (
                <div key={r.partnerId} className="flex items-center gap-3">
                  <UserAvatar avatarUrl={r.user.avatarUrl} name={r.user.name} size="sm" />
                  <span className="flex-1 truncate font-bold">{r.user.name}</span>
                  <button
                    type="button"
                    disabled={busy === r.partnerId}
                    onClick={() => void act(r.partnerId, () => studyHubApi.remove(r.partnerId), "Invite cancelled.")}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function ComparisonCard({
  partner,
  me,
  them,
  busy,
  onRemove,
}: {
  partner: PartnerUser;
  me: PartnerWeek | null;
  them: PartnerWeek | null;
  busy: boolean;
  onRemove: () => void;
}) {
  const rows: { label: string; mine: number | null; theirs: number | null; fmt: (n: number) => string }[] = [
    { label: "Focus time", mine: me?.focusMinutes ?? 0, theirs: them?.focusMinutes ?? 0, fmt: formatMinutes },
    { label: "Drills done", mine: me?.drillsCompleted ?? 0, theirs: them?.drillsCompleted ?? 0, fmt: String },
    { label: "Quizzes", mine: me?.quizzesCompleted ?? 0, theirs: them?.quizzesCompleted ?? 0, fmt: String },
    { label: "Avg readiness", mine: me?.readinessAvg ?? null, theirs: them?.readinessAvg ?? null, fmt: (n) => `${n}%` },
  ];
  const firstName = partner.name.split(" ")[0];
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs space-y-3">
      <div className="flex items-center gap-3">
        <UserAvatar avatarUrl={partner.avatarUrl} name={partner.name} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-extrabold">{partner.name}</p>
          <div className="mt-0.5 flex gap-3 text-[11px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-indigo-500" /> You
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-pink-500" /> {firstName}
            </span>
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onRemove}
          aria-label={`End partnership with ${partner.name}`}
          title="End partnership"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-500 hover:border-rose-300 hover:text-rose-600 cursor-pointer"
        >
          <UserMinus className="h-3.5 w-3.5" /> End
        </button>
      </div>
      {rows.map((r) => {
        const max = Math.max(r.mine ?? 0, r.theirs ?? 0, 1);
        return (
          <div key={r.label}>
            <p className="mb-1 font-bold text-slate-500">{r.label}</p>
            <BarRow value={r.mine} max={max} color="bg-indigo-500" text={r.mine === null ? "—" : r.fmt(r.mine)} />
            <BarRow value={r.theirs} max={max} color="bg-pink-500" text={r.theirs === null ? "—" : r.fmt(r.theirs)} />
          </div>
        );
      })}
    </div>
  );
}

function BarRow({ value, max, color, text }: { value: number | null; max: number; color: string; text: string }) {
  const pct = value === null ? 0 : Math.max(2, (value / max) * 100);
  return (
    <div className="mt-1 flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-16 text-right font-extrabold tabular-nums">{text}</span>
    </div>
  );
}
