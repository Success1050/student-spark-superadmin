"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Megaphone, PartyPopper, Send, Users } from "lucide-react";
import { commsApi, type WelcomeMessageSettings } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys, useInstitutionsList } from "@/hooks/useSuperAdminQueries";
import type { AdminBroadcastRow } from "@/lib/types/super-admin";
import { formatDateTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { PaginationBar } from "@/components/ui/DataState";

type Scope =
  | "ALL_USERS"
  | "ALL_INDEPENDENTS"
  | "NEW_INDEPENDENTS"
  | "ALL_SCHOOL_USERS"
  | "TERTIARY_USERS"
  | "NON_TERTIARY_USERS"
  | "SCHOOL_USERS"
  | "ALL_ADMINS"
  | "TERTIARY_ADMINS"
  | "NON_TERTIARY_ADMINS"
  | "SPECIFIC_SCHOOLS";

/** Who an announcement goes to. Grouped for the picker. */
const AUDIENCES: { group: string; options: { value: Scope; label: string; hint: string }[] }[] = [
  {
    group: "Everyone",
    options: [{ value: "ALL_USERS", label: "Every user", hint: "All students, parents, teachers and school staff." }],
  },
  {
    group: "Independent students (not in a school)",
    options: [
      { value: "ALL_INDEPENDENTS", label: "All independent students", hint: "Everyone who uses the app on their own." },
      { value: "NEW_INDEPENDENTS", label: "Newly joined independents", hint: "Only those who signed up in the last few days." },
    ],
  },
  {
    group: "Schools / institutions",
    options: [
      { value: "ALL_SCHOOL_USERS", label: "Everyone in any school", hint: "Narrow it down by role below." },
      { value: "TERTIARY_USERS", label: "Universities & polytechnics", hint: "Members of tertiary institutions." },
      { value: "NON_TERTIARY_USERS", label: "Secondary & other schools", hint: "Members of non-tertiary schools." },
      { value: "SCHOOL_USERS", label: "Users in specific schools", hint: "Pick the schools and roles below." },
    ],
  },
  {
    group: "School admins only",
    options: [
      { value: "ALL_ADMINS", label: "All school admins", hint: "Every institution admin." },
      { value: "TERTIARY_ADMINS", label: "Tertiary admins", hint: "Admins of universities & polytechnics." },
      { value: "NON_TERTIARY_ADMINS", label: "Non-tertiary admins", hint: "Admins of secondary & other schools." },
      { value: "SPECIFIC_SCHOOLS", label: "Admins of specific schools", hint: "Pick the schools below." },
    ],
  },
];

const ALL_OPTIONS = AUDIENCES.flatMap((g) => g.options);
const SCHOOL_SCOPES: Scope[] = ["ALL_SCHOOL_USERS", "TERTIARY_USERS", "NON_TERTIARY_USERS", "SCHOOL_USERS"];
const PICK_SCHOOLS: Scope[] = ["SCHOOL_USERS", "SPECIFIC_SCHOOLS"];
const ROLE_OPTIONS = [
  { value: "STUDENT", label: "Students" },
  { value: "PARENT", label: "Parents" },
  { value: "TEACHER", label: "Teachers" },
  { value: "SCHOOL_ADMIN", label: "School admins" },
  { value: "SCHOOL_FINANCE", label: "Bursars / finance" },
];
const CHANNEL_LABEL: Record<string, string> = { IN_APP: "In-app", PUSH: "Push notification", EMAIL: "Email" };
const DAY_CHOICES = [1, 3, 7, 14, 30];

/** Screen the notification opens when tapped (keys match the server allowlist). */
const OPEN_TARGETS: { value: string; label: string }[] = [
  { value: "NOTIFICATIONS", label: "Notifications (read the full message)" },
  { value: "HOME", label: "Home screen" },
  { value: "GAMES", label: "Games Arcade" },
  { value: "TOURNAMENTS", label: "Tournaments" },
  { value: "NOTES", label: "Notes & Quizzes" },
  { value: "EXAM_TRACKS", label: "Exam Tracks (JAMB / WAEC practice)" },
  { value: "DAILY_DRILL", label: "Daily Spark Drill" },
  { value: "STUDY_PLAN", label: "Study Plan" },
  { value: "OPPORTUNITIES", label: "Opportunities" },
  { value: "ELIBRARY", label: "E-Library" },
  { value: "PLANS", label: "Plans (upgrade)" },
  { value: "CREDITS", label: "Spark Credits" },
  { value: "REFERRALS", label: "Refer & Earn" },
  { value: "ADMIN_PORTAL", label: "School Admin Portal" },
];
const openTargetLabel = (v?: string | null) => OPEN_TARGETS.find((o) => o.value === v)?.label.replace(/ \(.*\)$/, "") || "";

const inputCls =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm";

function audienceLabel(b: AdminBroadcastRow): string {
  const scope = String(b.targetScope || "");
  const base = ALL_OPTIONS.find((o) => o.value === scope)?.label || scope.replace(/_/g, " ");
  const roles = (b.targetRoles || []).length && SCHOOL_SCOPES.includes(scope as Scope)
    ? ` · ${(b.targetRoles || []).map((r) => ROLE_OPTIONS.find((x) => x.value === r)?.label || r).join(", ")}`
    : "";
  const days = b.newWithinDays ? ` · joined in last ${b.newWithinDays} day${b.newWithinDays === 1 ? "" : "s"}` : "";
  return `${base}${roles}${days}`;
}

/**
 * Announcements: send a message to any audience (everyone, independents, newly joined,
 * school members by role, specific schools, school admins) + the automatic welcome message.
 */
export function AdminBroadcastsTab() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"NORMAL" | "IMPORTANT" | "URGENT">("NORMAL");
  const [targetScope, setTargetScope] = useState<Scope>("ALL_INDEPENDENTS");
  const [targetSchoolIds, setTargetSchoolIds] = useState<string[]>([]);
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  // 0 = no limit. NEW_INDEPENDENTS always uses a limit.
  const [newWithinDays, setNewWithinDays] = useState<number>(0);
  const [channels, setChannels] = useState<string[]>(["IN_APP", "PUSH"]);
  // "" = default: Notifications for users, the Admin Portal for admin-only audiences.
  const [openTarget, setOpenTarget] = useState("");
  const [sending, setSending] = useState(false);

  const isNew = targetScope === "NEW_INDEPENDENTS";
  const effectiveDays = isNew ? newWithinDays || 7 : newWithinDays;
  const isSchoolScope = SCHOOL_SCOPES.includes(targetScope);
  const pickSchools = PICK_SCHOOLS.includes(targetScope);

  const { data: historyData } = useQuery({
    queryKey: saKeys.broadcasts(page),
    queryFn: () => commsApi.listBroadcasts(page, 20),
  });
  const historyTargetsSchools = (historyData?.data || []).some(
    (b: AdminBroadcastRow) => (b.targetSchoolIds || []).length > 0,
  );
  const { data: schoolsData } = useInstitutionsList({ page: 1, limit: 100 }, pickSchools || historyTargetsSchools);

  const audiencePayload = useMemo(
    () => ({
      targetScope,
      targetSchoolIds: pickSchools ? targetSchoolIds : undefined,
      targetRoles: isSchoolScope ? targetRoles : undefined,
      newWithinDays: effectiveDays > 0 ? effectiveDays : null,
    }),
    [targetScope, pickSchools, targetSchoolIds, isSchoolScope, targetRoles, effectiveDays],
  );
  const canPreview = !pickSchools || targetSchoolIds.length > 0;
  const { data: preview, isFetching: previewLoading } = useQuery({
    queryKey: ["sa", "comms", "audience-preview", audiencePayload],
    queryFn: () => commsApi.previewAnnouncementAudience(audiencePayload),
    enabled: canPreview,
    staleTime: 30_000,
  });
  const reach = canPreview && typeof preview?.count === "number" ? preview.count : undefined;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    if (pickSchools && targetSchoolIds.length === 0) {
      toast.error("Select at least one school.");
      return;
    }
    if (!channels.length) {
      toast.error("Pick at least one way to send it.");
      return;
    }
    const who = ALL_OPTIONS.find((o) => o.value === targetScope)?.label || "this audience";
    if (
      !window.confirm(
        `Send "${subject.trim()}" to ${reach ?? "the selected"} user(s) (${who})?${
          channels.includes("EMAIL") && (reach ?? 0) > 500 ? "\n\nEmail to a large audience may take a while." : ""
        }`,
      )
    ) {
      return;
    }
    setSending(true);
    try {
      const res = await commsApi.sendAnnouncement({
        subject: subject.trim(),
        body: body.trim(),
        priority,
        channels,
        ...(openTarget ? { openTarget } : {}),
        ...audiencePayload,
      });
      toast.success(res.message);
      setSubject("");
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Compose */}
        <form
          onSubmit={handleSend}
          className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Megaphone className="h-4 w-4 text-indigo-500" />
            Send an announcement
          </div>

          <div>
            <label className="block font-semibold mb-1">Who should get it?</label>
            <select
              value={targetScope}
              onChange={(e) => {
                setTargetScope(e.target.value as Scope);
                setTargetSchoolIds([]);
                setTargetRoles([]);
                setNewWithinDays(0);
              }}
              className={inputCls}
            >
              {AUDIENCES.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              {ALL_OPTIONS.find((o) => o.value === targetScope)?.hint}
            </p>
          </div>

          {pickSchools && (
            <div>
              <label className="block font-semibold mb-1">Schools</label>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {(schoolsData?.data || []).map((s: any) => (
                  <label key={s.id} className="flex items-center gap-2 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={targetSchoolIds.includes(s.id)}
                      onChange={() => setTargetSchoolIds((prev) => toggle(prev, s.id))}
                    />
                    <SchoolLogo logoUrl={s.logoUrl} name={s.name} size="xs" />
                    <span className="font-medium truncate">{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {isSchoolScope && (
            <div>
              <label className="block font-semibold mb-1">Only these people (leave empty for everyone)</label>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_OPTIONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setTargetRoles((prev) => toggle(prev, r.value))}
                    className={`rounded-full border px-3 py-1 font-semibold transition ${
                      targetRoles.includes(r.value)
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">
              {isNew ? "Joined in the last" : "Only people who joined recently? (optional)"}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {!isNew && (
                <button
                  type="button"
                  onClick={() => setNewWithinDays(0)}
                  className={`rounded-full border px-3 py-1 font-semibold ${
                    newWithinDays === 0
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  Anyone
                </button>
              )}
              {DAY_CHOICES.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setNewWithinDays(d)}
                  className={`rounded-full border px-3 py-1 font-semibold ${
                    effectiveDays === d
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {d === 1 ? "24 hours" : `${d} days`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 font-semibold text-indigo-700 dark:text-indigo-300">
            <Users className="h-4 w-4" />
            {!canPreview
              ? "Pick at least one school to see how many people this reaches."
              : previewLoading && reach === undefined
                ? "Counting..."
                : reach === undefined
                  ? "Couldn't count the audience. Make sure the latest server update is deployed."
                  : `This will reach ${reach} ${reach === 1 ? "person" : "people"}.`}
          </div>

          <div>
            <label className="block font-semibold mb-1">Title *</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. 🎉 New: Games Arcade is live!"
              className={inputCls}
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Message *</label>
            <textarea
              required
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your announcement..."
              className={`${inputCls} p-3`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className={inputCls}>
                <option value="NORMAL">Normal</option>
                <option value="IMPORTANT">Important 📢</option>
                <option value="URGENT">Urgent 🚨</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Send as</label>
              <div className="space-y-1 pt-1">
                {["IN_APP", "PUSH", "EMAIL"].map((ch) => (
                  <label key={ch} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input type="checkbox" checked={channels.includes(ch)} onChange={() => setChannels((p) => toggle(p, ch))} />
                    {CHANNEL_LABEL[ch]}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Open when tapped</label>
            <select value={openTarget} onChange={(e) => setOpenTarget(e.target.value)} className={inputCls}>
              <option value="">
                Default:{" "}
                {["ALL_ADMINS", "TERTIARY_ADMINS", "NON_TERTIARY_ADMINS", "SPECIFIC_SCHOOLS"].includes(targetScope)
                  ? "School Admin Portal"
                  : "Notifications (read the full message)"}
              </option>
              {OPEN_TARGETS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              The screen people land on when they tap the notification. Pick a feature to send them straight to it.
            </p>
          </div>

          <button
            type="submit"
            disabled={sending || !canPreview}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? "Sending..." : `Send announcement${reach !== undefined ? ` (${reach})` : ""}`}
          </button>
        </form>

        {/* History */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden h-fit">
          <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold text-sm text-slate-900 dark:text-white">
            Sent announcements
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(Array.isArray(historyData?.data) ? historyData.data : []).map((b: AdminBroadcastRow) => (
              <div key={b.id} className="p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge label={b.priority} />
                    <span className="font-bold text-slate-900 dark:text-white">{b.subject}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">{formatDateTime(b.createdAt)}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">{b.body}</p>
                {b.sender && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <UserAvatar avatarUrl={b.sender.avatarUrl} name={b.sender.fullName} email={b.sender.email} size="xs" />
                    <span className="truncate">Sent by {b.sender.fullName || b.sender.email}</span>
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
                          <SchoolLogo logoUrl={sch.logoUrl} name={sch.name} size="xs" className="!h-4 !w-4 !rounded-full !text-[7px]" />
                          <span className="truncate">{sch.name}</span>
                        </span>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] text-slate-400">
                  To: <strong>{audienceLabel(b)}</strong> · Reached <strong>{b.recipientCount}</strong> via{" "}
                  {(b.deliveredChannels || []).map((c) => CHANNEL_LABEL[c] || c).join(", ")}
                  {b.openTarget ? <> · Opens <strong>{openTargetLabel(b.openTarget)}</strong></> : null}
                </p>
              </div>
            ))}
            {(historyData?.data || []).length === 0 && (
              <p className="py-12 text-center text-slate-500">No announcements sent yet.</p>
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

      <WelcomeMessageCard />
    </div>
  );
}

/** The message every new sign-up gets automatically. */
function WelcomeMessageCard() {
  const { data: raw, isError, isLoading, refetch } = useQuery({
    queryKey: ["sa", "comms", "welcome-message"],
    queryFn: () => commsApi.getWelcomeMessage(),
    retry: 1,
  });
  // The server may be older than this page (not deployed yet): never trust the shape.
  const valid = raw && typeof raw === "object" && typeof (raw as any).enabled === "boolean";
  if (!isLoading && (isError || !valid)) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 text-amber-800 dark:text-amber-200">
        The automatic welcome message needs the latest server update. Deploy the backend (and run the
        database migration), then reload this page.
      </div>
    );
  }
  const data: WelcomeMessageSettings | null = valid
    ? {
        enabled: Boolean((raw as any).enabled),
        title: String((raw as any).title || ""),
        body: String((raw as any).body || ""),
        audience: (raw as any).audience === "ALL" ? "ALL" : "INDEPENDENT",
        channels: Array.isArray((raw as any).channels) ? (raw as any).channels : ["IN_APP", "PUSH"],
        openTarget: String((raw as any).openTarget || "NOTIFICATIONS"),
      }
    : null;
  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-slate-500">
        Loading welcome message...
      </div>
    );
  }
  // Re-mount the form when the saved settings change, so it starts from them.
  return <WelcomeMessageForm key={JSON.stringify(data)} initial={data} onSaved={() => void refetch()} />;
}

function WelcomeMessageForm({
  initial,
  onSaved,
}: {
  initial: WelcomeMessageSettings;
  onSaved: () => void;
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const [audience, setAudience] = useState<"INDEPENDENT" | "ALL">(initial.audience);
  const [channels, setChannels] = useState<string[]>(initial.channels);
  const [openTarget, setOpenTarget] = useState(initial.openTarget || "NOTIFICATIONS");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await commsApi.updateWelcomeMessage({ enabled, title, body, audience, channels, openTarget });
      toast.success(enabled ? "Welcome message is on." : "Welcome message saved (off).");
      onSaved();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
          <PartyPopper className="h-4 w-4 text-amber-500" />
          Automatic welcome message
        </div>
        <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {enabled ? "On: sent to every new sign-up" : "Off: the standard welcome is sent"}
        </label>
      </div>
      <p className="text-[11px] text-slate-500">
        Sent once, automatically, the moment someone signs up. Write <code>{"{name}"}</code> to use their name.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 space-y-3">
          <div>
            <label className="block font-semibold mb-1">Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block font-semibold mb-1">Message</label>
            <textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} p-3`} />
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block font-semibold mb-1">Who gets it</label>
            <select value={audience} onChange={(e) => setAudience(e.target.value as any)} className={inputCls}>
              <option value="INDEPENDENT">New independent students only</option>
              <option value="ALL">Everyone who signs up</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Send as</label>
            <div className="space-y-1">
              {["IN_APP", "PUSH", "EMAIL"].map((ch) => (
                <label key={ch} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={channels.includes(ch)}
                    onChange={() => setChannels((p) => (p.includes(ch) ? p.filter((x) => x !== ch) : [...p, ch]))}
                  />
                  {CHANNEL_LABEL[ch]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Open when tapped</label>
            <select value={openTarget} onChange={(e) => setOpenTarget(e.target.value)} className={inputCls}>
              {OPEN_TARGETS.filter((o) => o.value !== "ADMIN_PORTAL").map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 font-bold text-white hover:bg-amber-600 disabled:opacity-60 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save welcome message
          </button>
        </div>
      </div>
    </div>
  );
}
