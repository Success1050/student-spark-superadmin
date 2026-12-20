"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  LocateFixed,
  MonitorSmartphone,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { extractWebApiError } from "@/lib/api/web-client";
import {
  addDaysYmd,
  lagosDateTimeToIso,
  lagosLongDate,
  lagosTime,
  lagosToday,
  STAFF_STATUS_LABEL,
  STAFF_STATUS_TONE,
  staffAttendanceApi,
  type StaffAttendanceSettings,
  type StaffDayRow,
} from "@/lib/api/staff-attendance.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton, EmptyState, ErrorState } from "@/components/ui/DataState";
import { useWebAuthStore } from "@/store/web-auth.store";

const MAX_RANGE_DAYS = 62;

const STATUS_FILTERS: Array<{ key: string; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "ON_TIME", label: "On time" },
  { key: "LATE", label: "Late" },
  { key: "ABSENT", label: "Absent" },
  { key: "NOT_YET", label: "Not yet" },
];

const ROLE_LABEL: Record<string, string> = {
  TEACHER: "Teacher",
  LECTURER: "Lecturer",
  SCHOOL_FINANCE: "Bursar",
  BURSAR: "Bursar",
  SCHOOL_ADMIN: "Admin",
};

function roleLabel(role?: string | null): string {
  const key = String(role || "").toUpperCase();
  return ROLE_LABEL[key] || key.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) || "Staff";
}

/** Current Lagos time as HH:mm. */
function lagosNowHHmm(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  return parts.slice(0, 5);
}

function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T12:00:00Z`).getTime();
  const b = new Date(`${to}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000) + 1;
}

export default function StaffSignInPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const today = lagosToday();
  const [date, setDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [markTarget, setMarkTarget] = useState<StaffDayRow | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const dayQuery = useQuery({
    queryKey: ["web", "school-admin", "staff-attendance", "day", date],
    queryFn: () => staffAttendanceApi.day(date),
    refetchInterval: date === today ? 60_000 : false,
  });
  const settingsQuery = useQuery({
    queryKey: ["web", "school-admin", "staff-attendance", "settings"],
    queryFn: () => staffAttendanceApi.settings(),
  });

  const report = dayQuery.data;
  const summary = report?.summary;
  const staff = useMemo(() => report?.staff ?? [], [report]);
  const isSchoolDay = !staff.length || staff.some((s) => s.status !== "NOT_A_SCHOOL_DAY");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (q && !`${s.fullName} ${s.staffId || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [staff, statusFilter, search]);

  const chips: Array<{ key: string; label: string; value: number; tone: string }> = [
    { key: "ON_TIME", label: "On time", value: summary?.onTime ?? 0, tone: "text-emerald-600 dark:text-emerald-400" },
    { key: "LATE", label: "Late", value: summary?.late ?? 0, tone: "text-amber-600 dark:text-amber-400" },
    { key: "ABSENT", label: "Absent", value: summary?.absent ?? 0, tone: "text-rose-600 dark:text-rose-400" },
    { key: "NOT_YET", label: "Not yet", value: summary?.notYet ?? 0, tone: "text-slate-600 dark:text-slate-300" },
  ];

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Teachers & Staff"
        title="Staff Daily Sign-in"
        subtitle="See who signed in today, when they came, and who is late or absent. Teachers sign in with the code on the Sign-in Board."
        schoolName={user?.schoolName}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              data-tour="staff-signin-board-link"
              href="/school-admin/staff-sign-in/board"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm"
            >
              <MonitorSmartphone className="h-4 w-4" /> Open Sign-in Board
            </Link>
            <button
              data-tour="staff-signin-export"
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" /> Export to Excel
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">Day</label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setDate((d) => addDaysYmd(d, -1))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
              />
              <button
                type="button"
                aria-label="Next day"
                disabled={date >= today}
                onClick={() => setDate((d) => (d >= today ? d : addDaysYmd(d, 1)))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {date !== today ? (
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className="ml-1 rounded-lg px-2 py-2 font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer hover:underline"
                >
                  Today
                </button>
              ) : null}
            </div>
          </div>
          <p className="pb-2 text-slate-500 dark:text-slate-400">
            {lagosLongDate(date)}
            {report?.resumeTime ? ` · Resumption ${report.resumeTime}` : ""}
          </p>
        </div>
      </PortalPageHeader>

      {/* Summary chips */}
      <div data-tour="staff-signin-summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setStatusFilter((f) => (f === c.key ? "ALL" : c.key))}
            className={`rounded-2xl border bg-white dark:bg-slate-900/90 p-4 text-left shadow-xs cursor-pointer transition ${
              statusFilter === c.key
                ? "border-indigo-400 ring-2 ring-indigo-500/20"
                : "border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300"
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{c.label}</p>
            <p className={`mt-1 text-2xl font-extrabold ${c.tone}`}>{dayQuery.isLoading ? "—" : c.value}</p>
            {summary?.total ? <p className="text-[11px] text-slate-400">of {summary.total} staff</p> : null}
          </button>
        ))}
      </div>

      {/* Staff list */}
      <div data-tour="staff-signin-list" className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  statusFilter === f.key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or staff ID"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        {!isSchoolDay ? (
          <p className="rounded-xl bg-cyan-50 dark:bg-cyan-950/30 px-3 py-2 text-xs text-cyan-800 dark:text-cyan-200">
            This day is not a school day (weekend or holiday), so nobody is marked absent.
          </p>
        ) : null}

        {dayQuery.isLoading ? (
          <DataTableSkeleton rows={6} />
        ) : dayQuery.isError ? (
          <ErrorState error={dayQuery.error} onRetry={() => void dayQuery.refetch()} compact />
        ) : !filtered.length ? (
          <EmptyState
            icon={Users}
            title={staff.length ? "No staff match this filter" : "No staff yet"}
            description={
              staff.length
                ? "Try another status or clear the search box."
                : "Add teachers and staff on the Teachers & Staff page first."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3 font-bold">Staff</th>
                  <th className="py-2 pr-3 font-bold">Signed in</th>
                  <th className="py-2 pr-3 font-bold">Signed out</th>
                  <th className="py-2 pr-3 font-bold">Status</th>
                  <th className="py-2 pr-3 font-bold">Classes</th>
                  <th className="py-2 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.userId} className="border-b border-slate-100 dark:border-slate-800/70 align-top">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar avatarUrl={s.avatarUrl} name={s.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white">{s.fullName}</p>
                          <p className="text-[11px] text-slate-500">
                            {roleLabel(s.role)}
                            {s.staffId ? ` · ${s.staffId}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-semibold">
                      {lagosTime(s.signedInAt)}
                      {s.signInMethod && s.signInMethod !== "CODE" ? (
                        <p className="text-[10px] font-normal text-slate-400">
                          {s.signInMethod === "ADMIN" ? "Marked by admin" : s.signInMethod.replace(/_/g, " ").toLowerCase()}
                        </p>
                      ) : null}
                      {s.note ? <p className="max-w-[180px] text-[10px] font-normal text-slate-400 italic">“{s.note}”</p> : null}
                    </td>
                    <td className="py-3 pr-3 font-semibold">{lagosTime(s.signedOutAt)}</td>
                    <td className="py-3 pr-3">
                      <StatusBadge label={STAFF_STATUS_LABEL[s.status] || s.status} tone={STAFF_STATUS_TONE[s.status] || "slate"} />
                    </td>
                    <td className="py-3 pr-3">
                      {s.classes?.length ? (
                        <div className="flex max-w-[260px] flex-wrap gap-1">
                          {s.classes.map((c) => (
                            <span
                              key={`${c.id}-${c.relation}`}
                              title={
                                c.relation === "FORM"
                                  ? "Form teacher"
                                  : c.relation === "SUBJECT"
                                    ? "Teaches a subject here"
                                    : "Class teacher"
                              }
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                c.relation === "FORM"
                                  ? "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {c.relation === "FORM" ? "★ " : ""}
                              {c.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {!s.signedInAt && s.status !== "NOT_A_SCHOOL_DAY" ? (
                        <button
                          type="button"
                          onClick={() => setMarkTarget(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                        >
                          <UserCheck className="h-3.5 w-3.5" /> Mark present
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[11px] text-slate-400">★ means form teacher of that class.</p>
          </div>
        )}
      </div>

      {settingsQuery.isError ? (
        <ErrorState title="Couldn't load sign-in settings" error={settingsQuery.error} onRetry={() => void settingsQuery.refetch()} compact />
      ) : settingsQuery.data ? (
        <SettingsCard
          key={JSON.stringify(settingsQuery.data)}
          initial={settingsQuery.data}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "staff-attendance"] });
          }}
        />
      ) : null}

      <MarkPresentModal
        key={markTarget?.userId || "none"}
        target={markTarget}
        date={date}
        defaultTime={date === today ? lagosNowHHmm() : report?.resumeTime || "08:00"}
        onClose={() => setMarkTarget(null)}
        onDone={() => {
          setMarkTarget(null);
          void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "staff-attendance", "day"] });
        }}
      />

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} today={today} schoolName={user?.schoolName} />
    </div>
  );
}

function MarkPresentModal({
  target,
  date,
  defaultTime,
  onClose,
  onDone,
}: {
  target: StaffDayRow | null;
  date: string;
  defaultTime: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [time, setTime] = useState(defaultTime);
  const [note, setNote] = useState("");
  const mark = useMutation({
    mutationFn: () =>
      staffAttendanceApi.mark({
        userId: target!.userId,
        date,
        signedInAt: time ? lagosDateTimeToIso(date, time) : undefined,
        note: note.trim(),
      }),
    onSuccess: () => {
      toast.success(`${target?.fullName || "Staff"} marked present`);
      onDone();
    },
    onError: (err) => toast.error(extractWebApiError(err)),
  });

  return (
    <ModalDialog
      open={Boolean(target)}
      onClose={onClose}
      title="Mark present"
      subtitle={target ? `${target.fullName} · ${lagosLongDate(date)}` : undefined}
      maxWidthClass="max-w-md"
    >
      <form
        className="space-y-4 text-xs"
        onSubmit={(e) => {
          e.preventDefault();
          if (!note.trim()) {
            toast.error("Please write a short note (why you are marking this person present).");
            return;
          }
          mark.mutate();
        }}
      >
        <div>
          <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">Time they arrived</label>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
          />
        </div>
        <div>
          <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">Note (required)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={300}
            placeholder="e.g. Phone had no data, I saw her at 7:50 AM."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mark.isPending || !note.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-45 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> {mark.isPending ? "Saving…" : "Mark present"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

function ExportModal({
  open,
  onClose,
  today,
  schoolName,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  schoolName?: string | null;
}) {
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);

  const span = from && to ? daysBetween(from, to) : 0;
  const rangeError =
    !from || !to
      ? "Pick both dates."
      : span < 1
        ? "The start date must be before the end date."
        : span > MAX_RANGE_DAYS
          ? `Pick ${MAX_RANGE_DAYS} days or fewer at a time.`
          : null;

  const runExport = async () => {
    if (rangeError) return;
    setBusy(true);
    try {
      const res = await staffAttendanceApi.range(from, to);
      const rows = res?.rows ?? [];
      if (!rows.length) {
        toast.error("No sign-in records in these dates.");
        return;
      }
      const log = rows.map((r, idx) => ({
        SN: idx + 1,
        Date: r.date,
        Name: r.fullName,
        "Staff ID": r.staffId || "",
        "Signed in": r.signedInAt ? lagosTime(r.signedInAt) : "",
        "Signed out": r.signedOutAt ? lagosTime(r.signedOutAt) : "",
        Status: STAFF_STATUS_LABEL[r.status] || r.status,
      }));

      const byPerson = new Map<string, { Name: string; "Staff ID": string; "On time": number; Late: number; Absent: number }>();
      for (const r of rows) {
        const cur = byPerson.get(r.userId) || {
          Name: r.fullName,
          "Staff ID": r.staffId || "",
          "On time": 0,
          Late: 0,
          Absent: 0,
        };
        if (r.status === "ON_TIME") cur["On time"] += 1;
        else if (r.status === "LATE") cur.Late += 1;
        else if (r.status === "ABSENT") cur.Absent += 1;
        byPerson.set(r.userId, cur);
      }
      const summary = Array.from(byPerson.values())
        .sort((a, b) => a.Name.localeCompare(b.Name))
        .map((p, idx) => ({ SN: idx + 1, ...p, "Days present": p["On time"] + p.Late }));

      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), "Summary");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(log), "Daily log");
      const base = (schoolName || "staff").replace(/[\\/:*?"<>|]/g, "").trim() || "staff";
      XLSX.writeFile(wb, `${base} staff sign-in ${from} to ${to}.xlsx`);
      toast.success("Excel file downloaded");
      onClose();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export staff sign-in"
      subtitle={`Download an Excel file for up to ${MAX_RANGE_DAYS} days.`}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">From</label>
            <input
              type="date"
              value={from}
              max={today}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">To</label>
            <input
              type="date"
              value={to}
              max={today}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            />
          </div>
        </div>
        {rangeError ? <p className="text-rose-600">{rangeError}</p> : null}
        <p className="text-slate-500">The file has a Summary sheet (days on time, late and absent for each person) and a Daily log sheet.</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || Boolean(rangeError)}
            onClick={() => void runExport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 font-bold text-white disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> {busy ? "Preparing…" : "Download"}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

function SettingsCard({ initial, onSaved }: { initial: StaffAttendanceSettings; onSaved: () => void }) {
  const [resumeTime, setResumeTime] = useState(initial.resumeTime || "08:00");
  const [grace, setGrace] = useState(String(initial.lateGraceMinutes ?? 0));
  const [lat, setLat] = useState(initial.latitude != null ? String(initial.latitude) : "");
  const [lng, setLng] = useState(initial.longitude != null ? String(initial.longitude) : "");
  const [radius, setRadius] = useState(String(initial.radiusMeters ?? 150));
  const [locating, setLocating] = useState(false);
  const hasLocation = initial.latitude != null && initial.longitude != null;

  const save = useMutation({
    mutationFn: (body: Parameters<typeof staffAttendanceApi.updateSettings>[0]) => staffAttendanceApi.updateSettings(body),
    onSuccess: () => {
      toast.success("Sign-in settings saved");
      onSaved();
    },
    onError: (err) => toast.error(extractWebApiError(err)),
  });

  const saveTimes = (e: React.FormEvent) => {
    e.preventDefault();
    const g = Number(grace);
    if (!/^\d{2}:\d{2}$/.test(resumeTime)) {
      toast.error("Pick a resumption time.");
      return;
    }
    if (!Number.isFinite(g) || g < 0 || g > 180) {
      toast.error("Late grace must be between 0 and 180 minutes.");
      return;
    }
    save.mutate({ resumeTime, lateGraceMinutes: Math.round(g) });
  };

  const saveLocation = () => {
    const la = Number(lat);
    const lo = Number(lng);
    const r = Number(radius);
    if (!lat || !lng || !Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
      toast.error("Enter a correct latitude and longitude, or tap “Use this device's location”.");
      return;
    }
    if (!Number.isFinite(r) || r < 20) {
      toast.error("Radius should be at least 20 metres.");
      return;
    }
    save.mutate({ latitude: la, longitude: lo, radiusMeters: Math.round(r) });
  };

  const useDeviceLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("This browser cannot share location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
        toast.success(`Location found (within about ${Math.round(pos.coords.accuracy)} m). Tap Save location.`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Location permission was refused." : "Could not get this device's location.");
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  };

  const inputCls =
    "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold";
  const labelCls = "mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400";

  return (
    <div data-tour="staff-signin-settings" className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 p-4 sm:p-5 shadow-xs">
      <div className="mb-4 flex items-center gap-2">
        <Settings2 className="h-4 w-4 text-indigo-500" />
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Sign-in settings</h2>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <form onSubmit={saveTimes} className="space-y-3">
          <p className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
            <Clock className="h-3.5 w-3.5" /> Resumption time
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Staff should arrive by</label>
              <input type="time" value={resumeTime} onChange={(e) => setResumeTime(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Late after (minutes)</label>
              <input
                type="number"
                min={0}
                max={180}
                value={grace}
                onChange={(e) => setGrace(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <p className="text-slate-500">
            Anyone who signs in more than {Number(grace) || 0} minute{Number(grace) === 1 ? "" : "s"} after {resumeTime || "the resumption time"} is marked Late.
          </p>
          <button
            type="submit"
            disabled={save.isPending}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 font-bold text-white disabled:opacity-45 cursor-pointer"
          >
            {save.isPending ? "Saving…" : "Save times"}
          </button>
        </form>

        <div className="space-y-3">
          <p className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
            <LocateFixed className="h-3.5 w-3.5" /> School location (optional)
          </p>
          <p className="rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-500">
            Signing in with phone location is coming with the next app update. You can save the school&apos;s location now so it is ready.
            For the best result, do this while standing inside the school.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={labelCls}>Latitude</label>
              <input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="6.5244" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Longitude</label>
              <input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" placeholder="3.3792" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Radius (m)</label>
              <input type="number" min={20} value={radius} onChange={(e) => setRadius(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={useDeviceLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
            >
              <LocateFixed className="h-3.5 w-3.5" /> {locating ? "Finding…" : "Use this device's location"}
            </button>
            <button
              type="button"
              onClick={saveLocation}
              disabled={save.isPending}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 font-bold text-white disabled:opacity-45 cursor-pointer"
            >
              Save location
            </button>
            {hasLocation ? (
              <button
                type="button"
                onClick={() => save.mutate({ clearLocation: true })}
                disabled={save.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 px-3.5 py-2 font-bold text-rose-600 cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove location
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
