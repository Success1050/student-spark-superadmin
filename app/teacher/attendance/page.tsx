"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Search,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

type AttendanceStatus = "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";
type TabMode = "ROLL_CALL" | "ELIGIBILITY" | "HISTORY";

function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getDefaultWeekdayStr(): string {
  const d = new Date();
  const dow = d.getDay();
  if (dow === 6) d.setDate(d.getDate() - 1);
  else if (dow === 0) d.setDate(d.getDate() - 2);
  return formatYmd(d);
}

function getWeekMondayStr(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dow = dt.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  dt.setDate(dt.getDate() + diffToMon);
  return formatYmd(dt);
}

function shiftDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + offsetDays);
  return formatYmd(dt);
}

function getMonToFriDays(mondayStr: string) {
  const [y, m, d] = mondayStr.split("-").map(Number);
  return [0, 1, 2, 3, 4].map((offset) => {
    const dt = new Date(y, (m || 1) - 1, (d || 1) + offset);
    return {
      dateStr: formatYmd(dt),
      dayShort: dt.toLocaleDateString(undefined, { weekday: "short" }),
      dayNum: dt.getDate(),
      monthShort: dt.toLocaleDateString(undefined, { month: "short" }),
    };
  });
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function TeacherAttendancePage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );
  const attendanceMode: "CLASS" | "SUBJECT" = isTertiary ? "SUBJECT" : "CLASS";
  const byClass = attendanceMode === "CLASS";

  const [tab, setTab] = useState<TabMode>("ROLL_CALL");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>(getDefaultWeekdayStr);
  const [weekMonday, setWeekMonday] = useState<string>(() =>
    getWeekMondayStr(getDefaultWeekdayStr()),
  );

  const [livePin, setLivePin] = useState<string | null>(null);
  const [savingRollCall, setSavingRollCall] = useState(false);
  const [rollCallMap, setRollCallMap] = useState<Record<string, AttendanceStatus>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [eligibilityFilter, setEligibilityFilter] = useState<"ALL" | "ELIGIBLE" | "AT_RISK">("ALL");

  // Detail modals
  const [inspectStudentId, setInspectStudentId] = useState<string | null>(null);
  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);

  const { data: assignedClasses = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
    enabled: byClass,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
    enabled: !byClass,
  });

  useEffect(() => {
    if (!byClass || !assignedClasses.length) return;
    if (selectedClassId && assignedClasses.some((c: any) => c.id === selectedClassId)) return;
    const preferred =
      assignedClasses.find((c: any) => c.isFormTeacher)?.id || assignedClasses[0]?.id || "";
    if (preferred) setSelectedClassId(preferred);
  }, [byClass, assignedClasses, selectedClassId]);

  useEffect(() => {
    if (byClass || !courses.length) return;
    if (selectedSubjectId && courses.some((c: any) => c.id === selectedSubjectId)) return;
    setSelectedSubjectId(courses[0]?.id || "");
  }, [byClass, courses, selectedSubjectId]);

  const activeTargetId = byClass ? selectedClassId : selectedSubjectId;

  const { data: summary, isLoading: summaryLoading, refetch } = useQuery({
    queryKey: [
      "web",
      "teacher",
      "att-summary",
      attendanceMode,
      activeTargetId,
      selectedDate,
      selectedTermId,
    ],
    queryFn: () =>
      teacherPortalApi.attendanceSummary(activeTargetId, {
        byClass,
        date: selectedDate,
        termId: selectedTermId || undefined,
      }),
    enabled: Boolean(activeTargetId),
  });

  const { data: studentDetail } = useQuery({
    queryKey: ["web", "teacher", "att-student", attendanceMode, activeTargetId, inspectStudentId],
    queryFn: () =>
      teacherPortalApi.studentAttendanceDetail(activeTargetId, inspectStudentId!, byClass),
    enabled: Boolean(activeTargetId && inspectStudentId),
  });

  const { data: sessionDetail } = useQuery({
    queryKey: ["web", "teacher", "att-session", attendanceMode, activeTargetId, inspectSessionId],
    queryFn: () =>
      teacherPortalApi.dailySessionDetail(activeTargetId, inspectSessionId!, byClass),
    enabled: Boolean(activeTargetId && inspectSessionId),
  });

  // Sync default current term from backend summary
  const terms: any[] = summary?.terms || [];
  useEffect(() => {
    if (!terms.length) return;
    if (selectedTermId && terms.some((t) => t.id === selectedTermId)) return;
    const current = terms.find((t) => t.isCurrent) || terms[0];
    if (current?.id) setSelectedTermId(current.id);
  }, [terms, selectedTermId]);

  // Reset edited rollCallMap when target or date changes so backend todayStatus shows cleanly
  useEffect(() => {
    setRollCallMap({});
    setLivePin(summary?.activePinSession?.pinCode || null);
  }, [activeTargetId, selectedDate, selectedTermId, summary?.activePinSession?.pinCode]);

  const activeTerm = terms.find((t) => t.id === selectedTermId) || terms.find((t) => t.isCurrent);
  const activeClass = assignedClasses.find((c: any) => c.id === activeTargetId);
  const activeCourse = courses.find((c: any) => c.id === activeTargetId);

  const canEdit = summary ? summary.canEdit !== false : true;
  const termClosed = Boolean(summary?.isTermClosed || activeTerm?.isClosed);
  const termLocked = Boolean(termClosed || summary?.isTermDisabled);
  const isAdminUser = ["SCHOOL_ADMIN", "SUPER_ADMIN"].includes(String(user?.role || "").toUpperCase());
  const isEditable = canEdit && !termLocked;

  const weekDays = useMemo(() => getMonToFriDays(weekMonday), [weekMonday]);
  const recordedDateSet = useMemo(
    () => new Set<string>(summary?.recordedDates || []),
    [summary?.recordedDates],
  );
  const isSelectedDateRecorded = recordedDateSet.has(selectedDate);

  const roster: any[] = summary?.roster || [];
  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((r) => {
      if (tab === "ELIGIBILITY") {
        if (eligibilityFilter === "ELIGIBLE" && !r.examEligible) return false;
        if (eligibilityFilter === "AT_RISK" && r.examEligible) return false;
      }
      if (!q) return true;
      return (
        String(r.fullName || "").toLowerCase().includes(q) ||
        String(r.matricOrAdmissionNo || "").toLowerCase().includes(q)
      );
    });
  }, [roster, searchQuery, tab, eligibilityFilter]);

  const handleSelectDate = (dateStr: string) => {
    if (!dateStr) return;
    setSelectedDate(dateStr);
    setWeekMonday(getWeekMondayStr(dateStr));
  };

  const handleShiftWeek = (deltaWeeks: number) => {
    const nextMon = shiftDateStr(weekMonday, deltaWeeks * 7);
    setWeekMonday(nextMon);
    setSelectedDate(nextMon);
  };

  const handleMarkAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = {};
    for (const r of roster) {
      next[r.studentId] = status;
    }
    setRollCallMap(next);
  };

  const handleGeneratePin = async () => {
    if (!activeTargetId || !isEditable) return;
    try {
      const res = await teacherPortalApi.generatePin(
        byClass
          ? { classId: activeTargetId, durationMinutes: 10 }
          : { subjectId: activeTargetId, durationMinutes: 10 },
      );
      setLivePin(res.pinCode);
      toast.success(`Live Check-In PIN: ${res.pinCode} (expires in 10 mins)`);
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleSaveRollCall = async () => {
    if (!activeTargetId || !roster.length || !isEditable) return;
    setSavingRollCall(true);
    try {
      const records = roster.map((r: any) => ({
        studentId: r.studentId,
        status: rollCallMap[r.studentId] || r.todayStatus || "PRESENT",
      }));
      await teacherPortalApi.submitRollCall({
        ...(byClass ? { classId: activeTargetId } : { subjectId: activeTargetId }),
        sessionDate: selectedDate,
        records,
      });
      setRollCallMap({});
      toast.success(
        `Saved ${byClass ? "class" : "course"} attendance for ${formatReadableDate(selectedDate)}!`,
      );
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingRollCall(false);
    }
  };

  const handleExportCurrentXlsx = async () => {
    const label = byClass
      ? activeClass?.name || "class"
      : activeCourse?.courseCode || "subject";
    const rows = roster.map((r: any, idx: number) => ({
      SN: idx + 1,
      StudentName: r.fullName,
      ID: r.matricOrAdmissionNo,
      Date: selectedDate,
      SelectedDateStatus: rollCallMap[r.studentId] || r.todayStatus || "Not Marked",
      TermPresent: r.presentCount ?? 0,
      TermLate: r.lateCount ?? 0,
      TermAbsent: r.absentCount ?? 0,
      TermAttendancePercent: `${r.attendancePercent ?? 0}%`,
      ExamEligible: r.examEligible ? "Yes" : "No",
    }));
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Attendance");
    XLSX.writeFile(wb, `${label}-${selectedDate}-attendance.xlsx`);
  };

  const handleExportFullTermXlsx = async () => {
    if (!activeTargetId) return;
    try {
      const report = await teacherPortalApi.termAttendanceReport(
        activeTargetId,
        selectedTermId || undefined,
        byClass,
      );
      const dateCols = (report?.sessionColumns || []).map((c: any) => c.dateStr);
      const rows = (report?.students || []).map((st: any, idx: number) => {
        const base: Record<string, any> = {
          SN: idx + 1,
          Name: st.fullName,
          ID: st.matricOrAdmissionNo,
        };
        for (const dt of dateCols) {
          base[dt] = st.byDate?.[dt] || "-";
        }
        base.Present = st.presentCount ?? 0;
        base.Late = st.lateCount ?? 0;
        base.Excused = st.excusedCount ?? 0;
        base.Absent = st.absentCount ?? 0;
        base["Term %"] = `${st.attendancePercent ?? 0}%`;
        return base;
      });
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Term Register");
      const targetName = byClass ? activeClass?.name : activeCourse?.courseCode;
      XLSX.writeFile(
        wb,
        `${targetName || "register"}-${report?.termName || "term"}-attendance.xlsx`,
      );
      toast.success("Exported full term attendance register!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow={byClass ? "Class Roll Call & Daily Register" : "Course Attendance & Check-In"}
        title={byClass ? "Class Attendance Register" : "Course Attendance Register"}
        subtitle={
          byClass
            ? "Non-tertiary attendance is taken once per day by class. Pick the term & weekday date below."
            : "Pick the semester/term & date, generate 10-minute student check-in PINs, and save roll call."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {/* PIN check-in is tertiary-only: primary & secondary students don't bring phones to school */}
            {isTertiary && (
              <button
                type="button"
                disabled={!isEditable}
                onClick={handleGeneratePin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" /> Generate PIN
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleExportCurrentXlsx()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export Date (.xlsx)
            </button>
            <button
              type="button"
              disabled={!isEditable || savingRollCall || !roster.length}
              onClick={() => void handleSaveRollCall()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />{" "}
              {savingRollCall ? "Saving..." : "Save Roll Call"}
            </button>
          </div>
        }
      >
        {/* Target (Class or Subject) + Term Selector + Date Context */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 text-xs">
          <div className="md:col-span-5">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              {byClass ? "Class (Form Roll Call)" : "Course / Subject"}
            </label>
            {byClass ? (
              <select
                value={activeTargetId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-bold"
              >
                {assignedClasses.length === 0 ? (
                  <option value="">No assigned classes found</option>
                ) : (
                  assignedClasses.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.studentCount ?? 0} students
                      {c.isFormTeacher ? " (Form Teacher)" : ""}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <select
                value={activeTargetId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-bold"
              >
                {courses.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode} · {c.name} ({c.className})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              {isTertiary ? "Academic Semester / Session" : "Academic Term / Session"}
            </label>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-bold"
            >
              {terms.length === 0 ? (
                <option value="">Current Active Term</option>
              ) : (
                terms.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.sessionName}
                    {t.isCurrent ? " (Current)" : ""}
                    {t.isClosed ? " · Closed" : ""}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              Jump to Exact Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleSelectDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            />
          </div>
        </div>
      </PortalPageHeader>

      {/* Mon-Fri Week Navigator + Active Date & Term Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-3 py-1 font-extrabold text-indigo-700 dark:text-indigo-300">
              <Calendar className="h-3.5 w-3.5" />
              {formatReadableDate(selectedDate)}
            </span>
            {activeTerm && (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 font-bold text-slate-700 dark:text-slate-200">
                {activeTerm.name} · {activeTerm.sessionName}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-1 font-extrabold ${
                isSelectedDateRecorded
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              {isSelectedDateRecorded ? "Roll Call Recorded ✓" : "Not Recorded Yet"}
            </span>
          </div>

          <div className="flex items-center gap-2 text-slate-500 font-semibold">
            <span>
              Total Sessions in Term:{" "}
              <strong className="text-slate-900 dark:text-white">
                {summary?.totalSessions ?? 0}
              </strong>
            </span>
            <span>·</span>
            <span>
              Class Avg:{" "}
              <strong className="text-indigo-600 dark:text-indigo-400">
                {summary?.summaryStats?.averageAttendancePercent ?? 0}%
              </strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleShiftWeek(-1)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            title="Previous Week"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="grid flex-1 grid-cols-5 gap-2">
            {weekDays.map((day) => {
              const active = day.dateStr === selectedDate;
              const recorded = recordedDateSet.has(day.dateStr);
              return (
                <button
                  key={day.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(day.dateStr)}
                  className={`relative flex flex-col items-center justify-center rounded-xl border py-2 px-1 transition-colors cursor-pointer ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 hover:border-indigo-300"
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase ${
                      active ? "text-indigo-100" : "text-slate-400"
                    }`}
                  >
                    {day.dayShort}
                  </span>
                  <span className="text-xs font-extrabold">
                    {day.dayNum} {day.monthShort}
                  </span>
                  {recorded && (
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        active ? "bg-emerald-300" : "bg-emerald-500"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleShiftWeek(1)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            title="Next Week"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Locks / Permissions Alerts */}
      {termClosed && (
        <ClosedTermBanner termName={activeTerm?.name} sessionName={activeTerm?.sessionName} isAdmin={isAdminUser} />
      )}

      {termLocked && !termClosed && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
          <Lock className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            {summary?.termLockReason ||
              "This academic term is closed or read-only. You can view and export past attendance, but new changes are locked."}
          </span>
        </div>
      )}

      {!canEdit && !termLocked && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-3.5 text-xs text-slate-600 dark:text-slate-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Read-only view: Class attendance is marked by the assigned Form Teacher or School Administrator.
          </span>
        </div>
      )}

      {isTertiary && livePin && (
        <div className="rounded-2xl border border-indigo-300 bg-indigo-600 p-5 text-center text-white shadow-lg">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-100">
            Active {byClass ? "Class" : "Lecture"} Check-In PIN (Valid 10 Mins)
          </p>
          <p className="mt-1.5 font-mono text-4xl font-black tracking-[0.35em]">
            {livePin}
          </p>
        </div>
      )}

      {/* 3 Sub-Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
          {[
            { id: "ROLL_CALL" as const, label: "Daily Roll Call", icon: CheckCircle2 },
            { id: "ELIGIBILITY" as const, label: "Standing & Eligibility", icon: Users },
            { id: "HISTORY" as const, label: "Session History", icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold cursor-pointer ${
                  tab === t.id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {tab === "ROLL_CALL" && isEditable && roster.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleMarkAll("PRESENT")}
                className="rounded-xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() => handleMarkAll("ABSENT")}
                className="rounded-xl border border-rose-200 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                Mark All Absent
              </button>
            </>
          )}
          {tab !== "HISTORY" && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter student..."
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs"
              />
            </div>
          )}
          {tab === "HISTORY" && (
            <button
              type="button"
              onClick={() => void handleExportFullTermXlsx()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Term Register (.xlsx)
            </button>
          )}
        </div>
      </div>

      {tab === "ELIGIBILITY" && (
        <div className="flex gap-2 text-xs">
          {(["ALL", "ELIGIBLE", "AT_RISK"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setEligibilityFilter(f)}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                eligibilityFilter === f
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
            >
              {f === "ALL"
                ? `All (${roster.length})`
                : f === "ELIGIBLE"
                  ? `Eligible (${summary?.summaryStats?.eligibleCount ?? 0})`
                  : `Below Threshold (${summary?.summaryStats?.belowThresholdCount ?? 0})`}
            </button>
          ))}
        </div>
      )}

      {tab === "HISTORY" ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs text-xs">
          {(summary?.recentSessions || []).length === 0 ? (
            <p className="p-10 text-center text-slate-400">
              No attendance sessions recorded yet for this term.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(summary?.recentSessions || []).map((sess: any) => (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => setInspectSessionId(sess.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      {formatReadableDate(sess.dateStr || String(sess.sessionDate).slice(0, 10))}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {sess.pinCode ? `Check-in PIN: ${sess.pinCode}` : "Manual Teacher Roll Call"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-emerald-700 dark:text-emerald-300">
                      P: {sess.presentCount}
                    </span>
                    <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                      L: {sess.lateCount}
                    </span>
                    <span className="rounded-lg bg-cyan-500/15 px-2.5 py-1 text-cyan-700 dark:text-cyan-300">
                      E: {sess.excusedCount}
                    </span>
                    <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-700 dark:text-rose-300">
                      A: {sess.absentCount}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-3.5">Student</th>
                  <th className="p-3.5">Term Attendance</th>
                  <th className="p-3.5">Standing</th>
                  <th className="p-3.5 text-right">
                    {tab === "ROLL_CALL" ? `Mark (${selectedDate})` : "Action"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summaryLoading ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-slate-400">
                      Loading {byClass ? "class" : "course"} attendance register...
                    </td>
                  </tr>
                ) : filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-10 text-center text-slate-400">
                      No enrolled students match this selection.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((r: any) => {
                    const current = rollCallMap[r.studentId] || r.todayStatus || "PRESENT";
                    return (
                      <tr key={r.studentId}>
                        <td className="p-3.5">
                          <p className="font-bold">{r.fullName}</p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {r.matricOrAdmissionNo}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <p className="font-bold">
                            {r.attendancePercent ?? 0}%{" "}
                            <span className="font-normal text-slate-400">
                              ({r.attendedCount ?? 0}/{r.totalSessions ?? 0})
                            </span>
                          </p>
                        </td>
                        <td className="p-3.5">
                          <StatusBadge
                            status={r.examEligible ? "ELIGIBLE" : "AT RISK"}
                            variant={r.examEligible ? "emerald" : "rose"}
                          />
                        </td>
                        <td className="p-3.5 text-right">
                          {tab === "ELIGIBILITY" ? (
                            <button
                              type="button"
                              onClick={() => setInspectStudentId(r.studentId)}
                              className="rounded-lg border border-indigo-200 dark:border-indigo-700 px-3 py-1 font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
                            >
                              View History
                            </button>
                          ) : (
                            <div className="inline-flex gap-1">
                              {(["PRESENT", "LATE", "EXCUSED", "ABSENT"] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() =>
                                    setRollCallMap((prev) => ({ ...prev, [r.studentId]: st }))
                                  }
                                  title={st}
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                                    current === st
                                      ? st === "PRESENT"
                                        ? "bg-emerald-600 text-white"
                                        : st === "LATE"
                                          ? "bg-amber-500 text-white"
                                          : st === "EXCUSED"
                                            ? "bg-cyan-600 text-white"
                                            : "bg-rose-600 text-white"
                                      : "border border-slate-200 dark:border-slate-700 text-slate-500"
                                  }`}
                                >
                                  {st[0]}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Per-Student Attendance Log Modal */}
      <ModalDialog
        open={Boolean(inspectStudentId)}
        onClose={() => setInspectStudentId(null)}
        title={studentDetail?.student?.fullName || "Student Attendance Breakdown"}
        maxWidthClass="max-w-lg"
      >
        {!studentDetail ? (
          <p className="py-6 text-center text-xs text-slate-400">Loading attendance logs...</p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap gap-3 font-bold">
              <span>Standing: {studentDetail.summary?.attendancePercent ?? 0}%</span>
              <span className="text-emerald-600">P: {studentDetail.summary?.presentCount ?? 0}</span>
              <span className="text-amber-600">L: {studentDetail.summary?.lateCount ?? 0}</span>
              <span className="text-cyan-600">E: {studentDetail.summary?.excusedCount ?? 0}</span>
              <span className="text-rose-600">A: {studentDetail.summary?.absentCount ?? 0}</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {(studentDetail.logs || []).map((log: any) => (
                <div key={log.sessionId} className="flex items-center justify-between py-2">
                  <span>
                    {log.weekday}, {log.dateStr}
                  </span>
                  <StatusBadge
                    status={log.status}
                    variant={
                      log.status === "PRESENT"
                        ? "emerald"
                        : log.status === "LATE"
                          ? "amber"
                          : log.status === "EXCUSED"
                            ? "cyan"
                            : "rose"
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Daily Session Breakdown Modal */}
      <ModalDialog
        open={Boolean(inspectSessionId)}
        onClose={() => setInspectSessionId(null)}
        title={
          sessionDetail?.session?.dateStr
            ? `Register · ${formatReadableDate(sessionDetail.session.dateStr)}`
            : "Daily Session Register"
        }
        maxWidthClass="max-w-lg"
      >
        {!sessionDetail ? (
          <p className="py-6 text-center text-xs text-slate-400">Loading session sheet...</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(sessionDetail.records || []).map((rec: any) => (
              <div key={rec.studentId} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-bold">{rec.fullName}</p>
                  <p className="font-mono text-[10px] text-slate-400">{rec.matricOrAdmissionNo}</p>
                </div>
                <StatusBadge
                  status={rec.status}
                  variant={
                    rec.status === "PRESENT"
                      ? "emerald"
                      : rec.status === "LATE"
                        ? "amber"
                        : rec.status === "EXCUSED"
                          ? "cyan"
                          : "rose"
                  }
                />
              </div>
            ))}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
