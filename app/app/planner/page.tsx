"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Flame,
  Mail,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { drillsApi, plannerApi, studentNotesApi } from "@/lib/api/student-core.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { getTodayIsoDate } from "@/lib/utils/format";
import { extractWebApiError } from "@/lib/api/web-client";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";

function PlannerAndDrillsContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { badgeTextFor } = usePremiumStudyAccess();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const userId = user?.id || "";
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [tab, setTab] = useState<"PLANNER" | "DRILLS" | "REPORT">("PLANNER");
  const hydratedRef = useRef(false);
  const [focusTopic, setFocusTopic] = useState<{ subjectKey: string; topic: string } | null>(null);

  // New Study Plan form (matching mobile customization options + validation)
  const [planName, setPlanName] = useState("");
  const [examDate, setExamDate] = useState("");
  const [durationDays, setDurationDays] = useState<number>(14);
  const [studyHoursRange, setStudyHoursRange] = useState<"3-4" | "5-6" | "7-8">("5-6");
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [aiOptions, setAiOptions] = useState({
    includeRevision: false,
    avoidWeekends: false,
    includeBreaks: true,
  });
  const [newCourse, setNewCourse] = useState("");
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);

  // Pomodoro Timer
  const [pomoMinutes, setPomoMinutes] = useState(25);
  const [pomoLeft, setPomoLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  // Active Drill Session
  const [drillSession, setDrillSession] = useState<any>(null);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillSummary, setDrillSummary] = useState<any>(null);
  const [drillReveal, setDrillReveal] = useState(false);
  const [drillFillInput, setDrillFillInput] = useState("");
  const [drillPicked, setDrillPicked] = useState<{
    correct: boolean;
    pickedOpt?: number;
  } | null>(null);

  // Weekly Report
  const reportCardRef = useRef<HTMLDivElement | null>(null);
  const [reportWeek, setReportWeek] = useState<string | null>(null);
  const [parentEmail, setParentEmail] = useState("");

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const pTab = String(searchParams.get("tab") || "").toUpperCase();
    if (pTab === "DRILLS" || pTab === "REPORT" || pTab === "PLANNER") {
      setTab(pTab as "PLANNER" | "DRILLS" | "REPORT");
    }
    const pTopic = searchParams.get("topic");
    const pSubject = searchParams.get("subject");
    if (pTopic && pSubject) {
      setFocusTopic({ subjectKey: pSubject, topic: pTopic });
      if (!pTab) setTab("DRILLS");
    }
  }, [searchParams]);

  useEffect(() => {
    if (!pomoRunning) return;
    if (pomoLeft <= 0) {
      setPomoRunning(false);
      toast.success("Focus block complete! Take a short break.");
      return;
    }
    const id = setInterval(() => setPomoLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoLeft]);

  const { data: adaptive, refetch: refetchAdaptive } = useQuery({
    queryKey: ["web", "planner", "adaptive"],
    queryFn: () => plannerApi.adaptiveOverview(),
    enabled: Boolean(userId),
  });

  const { data: courses = [], refetch: refetchCourses } = useQuery({
    queryKey: ["web", "planner", "courses", userId],
    queryFn: () => plannerApi.getCourses(userId),
    enabled: Boolean(userId),
  });

  const { data: userNotes = [] } = useQuery({
    queryKey: ["web", "notes", userId],
    queryFn: () => studentNotesApi.list(userId),
    enabled: Boolean(userId),
  });

  const { data: studyPlans = [], refetch: refetchPlans } = useQuery({
    queryKey: ["web", "planner", "plans", userId],
    queryFn: () => plannerApi.getPlans(userId),
    enabled: Boolean(userId),
  });

  const { data: drillToday, refetch: refetchDrillToday } = useQuery({
    queryKey: ["web", "drills", "today"],
    queryFn: () => drillsApi.today(),
    enabled: Boolean(userId),
  });

  const { data: progressData } = useQuery({
    queryKey: ["web", "drills", "progress"],
    queryFn: () => drillsApi.progress(),
    enabled: Boolean(userId) && tab === "DRILLS",
  });

  const { data: weeklyReport } = useQuery({
    queryKey: ["web", "reports", "weekly", reportWeek],
    queryFn: () => drillsApi.weeklyReport(reportWeek),
    enabled: Boolean(userId) && tab === "REPORT",
  });

  useEffect(() => {
    if (weeklyReport?.parentEmail) {
      setParentEmail(weeklyReport.parentEmail);
    }
  }, [weeklyReport]);

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourse.trim() || !userId) return;
    try {
      await plannerApi.addCourse(userId, newCourse.trim().toUpperCase(), "#6366f1");
      setNewCourse("");
      await refetchCourses();
      toast.success("Course added!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    if (!planName.trim()) {
      toast.error("Please enter a Study Plan Name before generating.");
      return;
    }
    if (!examDate.trim()) {
      toast.error("Please select your target Exam Date before generating.");
      return;
    }
    if (examDate < getTodayIsoDate()) {
      toast.error("Exam date cannot be in the past.");
      return;
    }
    if (selectedNoteIds.length === 0 && courses.length === 0) {
      toast.error(
        userNotes.length > 0
          ? "Please select at least one note or add a subject to build your timetable from."
          : `Please add at least one ${isTertiary ? "course" : "subject"} first.`,
      );
      return;
    }

    const parsedHours = parseInt(studyHoursRange.split("-")[0], 10) || 4;
    const selectedNoteTitles = userNotes
      .filter((n: any) => selectedNoteIds.includes(n.id))
      .map((n: any) => n.title);
    const subjectList =
      selectedNoteTitles.length > 0
        ? selectedNoteTitles
        : courses.map((c: any) => c.courseCode || c.name);

    setGeneratingPlan(true);
    try {
      await plannerApi.generatePlan({
        userId,
        planName: planName.trim(),
        examDate,
        duration: durationDays,
        hours: parsedHours,
        studyHours: studyHoursRange,
        noteIds: selectedNoteIds.length > 0 ? selectedNoteIds : undefined,
        subjects: subjectList,
        aiOptions,
      });
      toast.success("AI Study Plan generated!");
      setPlanName("");
      setExamDate("");
      setSelectedNoteIds([]);
      await Promise.all([refetchAdaptive(), refetchPlans()]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleTogglePlanTask = async (plan: any, taskId: string) => {
    if (!userId || !plan?.id) return;
    const completedIds = new Set<string>();
    (plan?.plan_data?.days ?? plan?.planData?.days ?? []).forEach((d: any) => {
      (d?.tasks ?? []).forEach((t: any) => {
        if (t.completed) completedIds.add(t.id);
      });
    });
    if (completedIds.has(taskId)) {
      completedIds.delete(taskId);
    } else {
      completedIds.add(taskId);
    }
    try {
      await plannerApi.toggleTasks(plan.id, userId, Array.from(completedIds));
      await Promise.all([refetchPlans(), refetchAdaptive()]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleToggleAdaptiveTask = async (task: any) => {
    if (!task?.id) return;
    try {
      await plannerApi.completeTask(task.id, !task.completed);
      await Promise.all([refetchAdaptive(), refetchPlans()]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleReschedule = async () => {
    try {
      const res = await plannerApi.rescheduleMissed();
      toast.success(res.message || `Rescheduled ${res.moved ?? 0} missed tasks!`);
      await refetchAdaptive();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleStartDailyDrill = async () => {
    try {
      const res = await drillsApi.startToday();
      if (!res.session) {
        toast.info(res.message || "No drill items due right now.");
        return;
      }
      setDrillSession(res.session);
      setDrillIdx(0);
      setDrillSummary(null);
      setDrillReveal(false);
      setDrillFillInput("");
      setDrillPicked(null);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleStartFixDrill = async (subjectKey: string, topic: string) => {
    try {
      const res = await drillsApi.startFix(subjectKey, topic);
      if (!res.session) {
        toast.info(res.message || "No fix drill items generated.");
        return;
      }
      setDrillSession(res.session);
      setDrillIdx(0);
      setDrillSummary(null);
      setDrillReveal(false);
      setDrillFillInput("");
      setDrillPicked(null);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleAnswerDrill = async (correct: boolean) => {
    if (!drillSession) return;
    const item = drillSession.items?.[drillIdx];
    if (!item) return;
    try {
      const res = await drillsApi.answer(drillSession.id, {
        itemId: item.id,
        correct,
      });
      setDrillReveal(false);
      setDrillFillInput("");
      setDrillPicked(null);
      if (res.completed) {
        setDrillSummary(res.summary);
        setDrillSession(null);
        await refetchDrillToday();
        void queryClient.invalidateQueries({ queryKey: ["web", "drills", "progress"] });
      } else {
        setDrillIdx((i) => i + 1);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleDownloadWeeklyImage = async () => {
    if (!reportCardRef.current) return;
    try {
      const url = await toPng(reportCardRef.current, { pixelRatio: 2 });
      const a = document.createElement("a");
      a.href = url;
      a.download = "studentspark-weekly-report.png";
      a.click();
      toast.success("Report image downloaded!");
    } catch {
      toast.error("Could not export report image.");
    }
  };

  const currentDrillItem = drillSession?.items?.[drillIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Adaptive Planner, Focus Timer &amp; Drills
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Stay on track with AI study timetables, Pomodoro sessions, daily drills &amp; weekly reports.
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {[
            { id: "PLANNER" as const, label: "Study Planner & Timer" },
            { id: "DRILLS" as const, label: "Daily Drills" },
            { id: "REPORT" as const, label: "Weekly Report" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "PLANNER" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            {/* Today's Adaptive Overview */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase text-cyan-600 dark:text-cyan-400">
                    {adaptive?.plan?.planName || "Today's Study Queue"}
                  </p>
                  <p className="text-lg font-extrabold">
                    {adaptive?.week
                      ? `${adaptive.week.completed}/${adaptive.week.total} tasks this week (${adaptive.week.percent}%)`
                      : "Adaptive Schedule"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {adaptive?.examCountdown?.daysLeft !== undefined && (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 px-3 py-1.5 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                      <Calendar className="h-3.5 w-3.5" />
                      {adaptive.examCountdown.daysLeft}d to {adaptive.examCountdown.label || "Exam"}
                    </span>
                  )}
                  {(adaptive?.missedCount ?? 0) > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleReschedule()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-400 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reschedule {adaptive.missedCount} Missed
                      </button>
                      {badgeTextFor("smart_reschedule") && (
                        <PremiumLimitBadge text={badgeTextFor("smart_reschedule")!} />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {adaptive?.week && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(2, adaptive.week.percent || 0))}%` }}
                  />
                </div>
              )}

              {(adaptive?.todayTasks || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No tasks scheduled for today yet. Generate an AI study plan on the right!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {adaptive.todayTasks.map((task: any) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleAdaptiveTask(task)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                      >
                        <CheckCircle2
                          className={`h-5 w-5 shrink-0 ${
                            task.completed ? "text-emerald-500" : "text-slate-300"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`font-bold ${
                                task.completed
                                  ? "line-through text-slate-400"
                                  : "text-slate-900 dark:text-white"
                              }`}
                            >
                              {task.title}
                            </p>
                            {(task.rescheduledFrom || task.movedFrom) && (
                              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                                Moved from {task.rescheduledFrom || task.movedFrom}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-500">
                            {task.courseCode} · {task.durationMinutes} min{" "}
                            {task.timeLabel ? `· ${task.timeLabel}` : ""}
                          </p>
                        </div>
                      </button>

                      <Link
                        href={
                          typeof task.deepLink === "string" && task.deepLink.startsWith("/app")
                            ? task.deepLink
                            : task.noteId
                              ? "/app/academics"
                              : `/app/planner?tab=DRILLS&subject=${encodeURIComponent(
                                  task.courseCode || "",
                                )}&topic=${encodeURIComponent(task.title || "")}`
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Courses / Subjects Manager */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {isTertiary ? "Your Courses" : "Your Subjects"}
              </p>
              <form onSubmit={handleAddCourse} className="flex gap-2">
                <input
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  placeholder={isTertiary ? "e.g. MTH 101" : "e.g. BIOLOGY or MATHEMATICS"}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs uppercase"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {courses.map((c: any) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
                  >
                    {c.courseCode || c.name}
                    <button
                      type="button"
                      onClick={async () => {
                        await plannerApi.deleteCourse(userId, c.id);
                        void refetchCourses();
                      }}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Saved Study Plans & Multi-Day Timetables */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Generated Study Plans ({studyPlans.length})
                </p>
              </div>
              {studyPlans.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No saved study plans yet. Customize options and build your first timetable.
                </p>
              ) : (
                <div className="space-y-3">
                  {studyPlans.map((plan: any, idx: number) => {
                    const pid = String(plan.id || idx);
                    const days = plan.plan_data?.days || plan.planData?.days || [];
                    const isOpen = expandedPlanId ? expandedPlanId === pid : idx === 0;
                    const totalTasks = days.reduce(
                      (s: number, d: any) => s + (d.tasks?.length || 0),
                      0,
                    );
                    const doneTasks = days.reduce(
                      (s: number, d: any) =>
                        s + (d.tasks || []).filter((t: any) => t.completed).length,
                      0,
                    );
                    return (
                      <div
                        key={pid}
                        className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedPlanId(isOpen ? "__none__" : pid)}
                          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-extrabold text-slate-900 dark:text-white">
                              {plan.plan_name || plan.planName || "Study Plan"}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {days.length} days · {doneTasks}/{totalTasks} tasks completed
                            </p>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                          )}
                        </button>

                        {isOpen && days.length > 0 && (
                          <div className="border-t border-slate-200/70 dark:border-slate-800 p-3 space-y-2 max-h-[380px] overflow-y-auto">
                            {days.map((day: any, dIdx: number) => {
                              const dKey = `${pid}-${day.day_number ?? dIdx}`;
                              const dayExpanded = expandedDayKey
                                ? expandedDayKey === dKey
                                : dIdx === 0;
                              return (
                                <div
                                  key={dKey}
                                  className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedDayKey(dayExpanded ? "__none__" : dKey)
                                    }
                                    className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                                  >
                                    <div>
                                      <p className="font-bold">
                                        Day {day.day_number || dIdx + 1}: {day.day_name || day.date}{" "}
                                        {day.is_break_day ? "· Rest / Revision" : ""}
                                      </p>
                                      {day.daily_focus && (
                                        <p className="text-[11px] text-slate-500">
                                          {day.daily_focus}
                                        </p>
                                      )}
                                    </div>
                                    <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                                      {(day.tasks || []).length} tasks
                                    </span>
                                  </button>

                                  {dayExpanded && (day.tasks || []).length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                      {day.tasks.map((t: any) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => void handleTogglePlanTask(plan, t.id)}
                                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-slate-800 px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                                        >
                                          <div className="min-w-0">
                                            <p
                                              className={`font-semibold ${
                                                t.completed
                                                  ? "line-through text-slate-400"
                                                  : "text-slate-800 dark:text-slate-200"
                                              }`}
                                            >
                                              {t.topic || t.title}
                                            </p>
                                            <p className="text-[10px] text-slate-500">
                                              {t.subject} · {t.duration_minutes || 30} min
                                              {t.suggested_time ? ` · ${t.suggested_time}` : ""}
                                            </p>
                                          </div>
                                          <CheckCircle2
                                            className={`h-4 w-4 shrink-0 ${
                                              t.completed
                                                ? "text-emerald-500"
                                                : "text-slate-300"
                                            }`}
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Pomodoro Focus Timer */}
            <div className="rounded-3xl bg-gradient-to-br from-[#0e7490] via-[#0284c7] to-[#4f46e5] p-6 text-white shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-100">
                  <Timer className="h-4 w-4" />
                  Pomodoro Focus Timer
                </span>
                <div className="flex gap-1.5">
                  {[15, 25, 50].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPomoRunning(false);
                        setPomoMinutes(m);
                        setPomoLeft(m * 60);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer ${
                        pomoMinutes === m ? "bg-white text-indigo-700" : "bg-white/15"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-center font-mono text-5xl font-extrabold tracking-tight py-2">
                {String(Math.floor(pomoLeft / 60)).padStart(2, "0")}:
                {String(pomoLeft % 60).padStart(2, "0")}
              </p>

              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPomoRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 cursor-pointer"
                >
                  {pomoRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {pomoRunning ? "Pause" : "Start Focus"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoLeft(pomoMinutes * 60);
                  }}
                  className="rounded-xl bg-white/15 p-2.5 hover:bg-white/25 cursor-pointer"
                  aria-label="Reset timer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Generate AI Study Plan (matching all mobile customizations) */}
            <form
              onSubmit={handleGeneratePlan}
              noValidate
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Calendar className="h-4 w-4 text-indigo-500" />
                  Generate AI Study Timetable
                </div>
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                  AI Powered
                </span>
              </div>

              <div>
                <label className="mb-1 block font-semibold">Study Plan Name *</label>
                <input
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="e.g. Finals Sprint"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold">Exam Date *</label>
                  <input
                    type="date"
                    min={getTodayIsoDate()}
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Plan Duration</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[7, 14, 30].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setDurationDays(days)}
                        className={`rounded-xl py-2 font-bold cursor-pointer transition-colors ${
                          durationDays === days
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {days} Days
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Select Notes */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                    Select Your Notes ({selectedNoteIds.length} selected)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {userNotes.length} available
                  </span>
                </div>
                {userNotes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-3 py-2.5 text-[11px] text-slate-500">
                    No summarized notes yet. Add {isTertiary ? "courses" : "subjects"} on the left or upload notes in AI Study Studio.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {userNotes.map((n: any) => {
                      const picked = selectedNoteIds.includes(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() =>
                            setSelectedNoteIds((prev) =>
                              prev.includes(n.id)
                                ? prev.filter((x) => x !== n.id)
                                : [...prev, n.id],
                            )
                          }
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left cursor-pointer ${
                            picked
                              ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold"
                              : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          <span className="truncate">{n.title}</span>
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              picked ? "text-indigo-600" : "text-slate-300"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Daily Study Hours Presets */}
              <div className="space-y-1.5">
                <label className="font-semibold block">Daily Study Hours</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["3-4", "5-6", "7-8"] as const).map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setStudyHoursRange(hrs)}
                      className={`rounded-xl py-2 font-bold cursor-pointer ${
                        studyHoursRange === hrs
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {hrs}h / day
                    </button>
                  ))}
                </div>
              </div>

              {/* AI Customization Toggles */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500" />
                  AI Customization
                </div>
                {[
                  {
                    key: "includeRevision" as const,
                    label: "Include revision days",
                    icon: RefreshCw,
                  },
                  {
                    key: "avoidWeekends" as const,
                    label: "Avoid weekends",
                    icon: Moon,
                  },
                  {
                    key: "includeBreaks" as const,
                    label: "Include break reminders",
                    icon: Flame,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const on = aiOptions[opt.key];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setAiOptions((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                      }
                      className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                        <Icon className="h-3.5 w-3.5 text-slate-400" />
                        {opt.label}
                      </span>
                      <span
                        className={`h-5 w-9 rounded-full p-0.5 transition-colors flex items-center ${
                          on ? "bg-indigo-600 justify-end" : "bg-slate-300 dark:bg-slate-700 justify-start"
                        }`}
                      >
                        <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={generatingPlan}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generatingPlan ? "Building Plan..." : "Build AI Timetable"}
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === "DRILLS" && (
        <div className="space-y-5">
          {focusTopic && !drillSession && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 p-4 text-xs">
              <div>
                <p className="font-bold text-indigo-800 dark:text-indigo-200">
                  Focused Fix Drill Ready
                </p>
                <p className="text-indigo-600 dark:text-indigo-300">
                  {focusTopic.subjectKey} · {focusTopic.topic}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleStartFixDrill(focusTopic.subjectKey, focusTopic.topic)}
                  className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Practice This Topic
                </button>
                <button
                  type="button"
                  onClick={() => setFocusTopic(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {drillSession && currentDrillItem ? (
            <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {currentDrillItem.subject} · {currentDrillItem.topic}
                </span>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-mono font-bold text-slate-500">
                  {String(currentDrillItem.question?.type || "MCQ")} · {drillIdx + 1} /{" "}
                  {drillSession.items?.length}
                </span>
              </div>

              {String(currentDrillItem.question?.type || "").toUpperCase() === "FLASHCARD" ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setDrillReveal((r) => !r)}
                    className="w-full min-h-[180px] rounded-2xl border-2 border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-950/30 p-6 text-center cursor-pointer flex flex-col items-center justify-center"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                      {drillReveal ? "Answer" : "Flashcard Front · Tap to Flip"}
                    </span>
                    <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                      {drillReveal
                        ? currentDrillItem.question?.answer || currentDrillItem.question?.explanation
                        : currentDrillItem.question?.prompt}
                    </p>
                  </button>
                  {drillReveal && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => void handleAnswerDrill(false)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-500/10 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        <XCircle className="h-4 w-4" /> Missed It
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAnswerDrill(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Got It
                      </button>
                    </div>
                  )}
                </div>
              ) : String(currentDrillItem.question?.type || "").toUpperCase() === "FILL" ? (
                <div className="space-y-4">
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {currentDrillItem.question?.prompt}
                  </p>
                  <input
                    value={drillFillInput}
                    disabled={Boolean(drillPicked)}
                    onChange={(e) => setDrillFillInput(e.target.value)}
                    placeholder="Type your exact answer..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm"
                  />
                  {!drillPicked ? (
                    <button
                      type="button"
                      disabled={!drillFillInput.trim()}
                      onClick={() => {
                        const expected = String(currentDrillItem.question?.answer || "")
                          .toLowerCase()
                          .trim();
                        const actual = drillFillInput.toLowerCase().trim();
                        setDrillPicked({ correct: Boolean(actual && expected && actual === expected) });
                      }}
                      className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      Check Answer
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <div
                        className={`rounded-xl border p-3 text-xs ${
                          drillPicked.correct
                            ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                            : "border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        <p className="font-bold">
                          {drillPicked.correct
                            ? "Correct!"
                            : `Expected Answer: ${currentDrillItem.question?.answer}`}
                        </p>
                        {currentDrillItem.question?.explanation && (
                          <p className="mt-1">{currentDrillItem.question.explanation}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAnswerDrill(drillPicked.correct)}
                        className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Continue
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {currentDrillItem.question?.prompt}
                  </p>
                  <div className="space-y-2">
                    {(
                      currentDrillItem.question?.options ||
                      (String(currentDrillItem.question?.type || "").toUpperCase() === "TRUE_FALSE"
                        ? ["True", "False"]
                        : [])
                    ).map((opt: string, idx: number) => {
                      const isCorrect = idx === currentDrillItem.question?.answerIndex;
                      const isPicked = drillPicked?.pickedOpt === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(drillPicked)}
                          onClick={() =>
                            setDrillPicked({ correct: isCorrect, pickedOpt: idx })
                          }
                          className={`w-full rounded-xl border px-4 py-3 text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                            drillPicked
                              ? isCorrect
                                ? "border-emerald-500 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300"
                                : isPicked
                                  ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : "border-slate-200 dark:border-slate-800 opacity-60"
                              : "border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {drillPicked && (
                    <div className="space-y-3">
                      {currentDrillItem.question?.explanation && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-600 dark:text-slate-300">
                          {currentDrillItem.question.explanation}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleAnswerDrill(drillPicked.correct)}
                        className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
                      >
                        Next Question
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-3xl bg-gradient-to-br from-[#6366f1] to-[#8b5cf6] p-6 text-white shadow-lg space-y-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-indigo-100">
                    <Zap className="h-4 w-4 text-amber-300" />
                    Daily Spark Drill
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                    <Flame className="h-3.5 w-3.5 text-amber-300" />
                    {drillToday?.streak ?? 0}d Streak
                  </span>
                </div>
                <h2 className="text-2xl font-extrabold">
                  {drillToday?.doneToday
                    ? "Today's Drill Completed!"
                    : `${drillToday?.dueCount ?? 0} Questions Due for Review`}
                </h2>
                {drillSummary && (
                  <p className="rounded-xl bg-white/15 p-3 text-xs font-semibold">
                    Last Drill: {drillSummary.accuracy}% accuracy · +{drillSummary.xp} XP
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleStartDailyDrill()}
                    className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 cursor-pointer"
                  >
                    {drillToday?.doneToday ? "Run Extra Review Drill" : "Start Daily Drill"}
                  </button>
                  {badgeTextFor("spark_drill") && (
                    <PremiumLimitBadge text={badgeTextFor("spark_drill")!} />
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Weak Topics to Fix
                  </p>
                  {badgeTextFor("topic_fix") && (
                    <PremiumLimitBadge text={badgeTextFor("topic_fix")!} />
                  )}
                </div>
                {(progressData?.subjects || []).length === 0 ? (
                  <p className="py-6 text-xs text-slate-500">
                    Complete practice quizzes or exam tracks to unlock weak-topic fix drills.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {progressData.subjects.slice(0, 6).map((sub: any) => (
                      <div
                        key={sub.subjectKey}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold">{sub.subject}</p>
                          <p className="text-slate-500">Readiness: {sub.readiness}%</p>
                        </div>
                        {sub.weakest?.[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleStartFixDrill(sub.subjectKey, sub.weakest[0].topic)
                            }
                            className="rounded-lg bg-rose-500/15 px-3 py-1.5 font-bold text-rose-600 dark:text-rose-300 cursor-pointer"
                          >
                            Fix {sub.weakest[0].topic}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "REPORT" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs">
              <button
                type="button"
                disabled={!weeklyReport?.previousWeek}
                onClick={() => setReportWeek(weeklyReport?.previousWeek || null)}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous Week
              </button>
              <span className="font-bold text-slate-600 dark:text-slate-300">
                {weeklyReport?.weekLabel || "This Week"}
              </span>
              <button
                type="button"
                disabled={!weeklyReport?.nextWeek}
                onClick={() => setReportWeek(weeklyReport?.nextWeek || null)}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 disabled:opacity-40 cursor-pointer"
              >
                Next Week
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              ref={reportCardRef}
              className="rounded-3xl bg-gradient-to-br from-[#1e1b4b] via-[#312e81] to-[#4f46e5] p-6 text-white shadow-xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                    StudentSpark Weekly Report
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold">
                    {weeklyReport?.stats?.headline || "Weekly Study Summary"}
                  </h2>
                </div>
                <img
                  src="/logo/adaptive-icon.png"
                  alt="StudentSpark"
                  className="h-10 w-10 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Tasks Done</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {weeklyReport?.stats?.tasksCompleted ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Study Time</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {weeklyReport?.stats?.studyMinutes ?? 0}m
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Drill Accuracy</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {weeklyReport?.stats?.drillAccuracy !== null &&
                    weeklyReport?.stats?.drillAccuracy !== undefined
                      ? `${weeklyReport.stats.drillAccuracy}%`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/15 p-3">
                  <p className="text-indigo-200">Streak</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {weeklyReport?.stats?.longestStreak ?? weeklyReport?.stats?.streak ?? 0}d
                  </p>
                </div>
              </div>

              {weeklyReport?.stats?.weakest && (
                <div className="rounded-2xl bg-white/10 p-3 text-xs flex items-center justify-between gap-2">
                  <span>
                    Needs Attention:{" "}
                    <strong>
                      {weeklyReport.stats.weakest.subject} · {weeklyReport.stats.weakest.topic}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab("DRILLS");
                      void handleStartFixDrill(
                        weeklyReport.stats.weakest.subjectKey || weeklyReport.stats.weakest.subject,
                        weeklyReport.stats.weakest.topic,
                      );
                    }}
                    className="rounded-lg bg-white px-2.5 py-1 font-bold text-indigo-700 cursor-pointer"
                  >
                    Fix it →
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadWeeklyImage()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download Shareable Report PNG
            </button>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs self-start">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Mail className="h-4 w-4 text-indigo-500" />
              Weekly Parent Email Digest
            </div>
            <p className="text-slate-500">
              Send your weekly progress card automatically to a parent or guardian email.
            </p>
            <input
              type="email"
              value={parentEmail}
              onChange={(e) => setParentEmail(e.target.value)}
              placeholder="parent@example.com"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await drillsApi.saveParentEmail(parentEmail.trim() || null);
                    toast.success(res.message || "Parent digest email saved!");
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  }
                }}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
              >
                Save Parent Email
              </button>
              {parentEmail.trim() && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await drillsApi.saveParentEmail(null);
                      setParentEmail("");
                      toast.success("Parent email digest turned off.");
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    }
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold text-rose-500 cursor-pointer"
                >
                  Turn off
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentPlannerAndDrillsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Planner...</div>}>
      <PlannerAndDrillsContent />
    </Suspense>
  );
}
