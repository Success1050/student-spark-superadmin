"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Flame,
  Loader2,
  Mail,
  Moon,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Compass,
  Library,
  GitBranch,
  Timer,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { drillsApi, plannerApi, studentNotesApi } from "@/lib/api/student-core.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { getTodayIsoDate } from "@/lib/utils/format";
import { confirmDialog } from "@/lib/utils/confirm";
import { extractWebApiError } from "@/lib/api/web-client";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";
import FocusTimerPanel from "@/components/planner/FocusTimerPanel";
import {
  adaptivePlanApi,
  stepsOf,
  webHrefForStep,
  type SessionStep,
  type StudyNowSuggestion,
} from "@/lib/api/adaptive-plan.api";

const STEP_NAME: Record<SessionStep["type"], string> = {
  NOTE: "Note",
  QUIZ: "Quiz",
  DRILL: "Drill",
  EXAM_TOPIC: "Lesson",
  PAST_QUESTION: "Past Qs",
  FOCUS: "Focus",
};


function courseLabelOf(c: any): string {
  return String(c?.course_code || c?.courseCode || c?.name || "").trim();
}

function formatShortDate(ymd?: string | null): string {
  if (!ymd) return "";
  const [y, m, d] = String(ymd).split("-").map(Number);
  if (!y || !m || !d) return String(ymd);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m === 0) return "0m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r > 0 ? `${h}h ${r}m` : `${h}h`;
}

function formatWeekRange(start?: string | null, end?: string | null): string {
  if (!start || !end) return "This Week";
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

function looseMatch(given: string, expected: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const a = norm(given);
  const b = norm(expected);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 3 && b.includes(a)) return true;
  if (b.length >= 3 && a.includes(b)) return true;
  return false;
}

function taskActionInfo(task: any): {
  label: string;
  href?: string;
  switchToDrills?: boolean;
} {
  const deepLink = typeof task?.deepLink === "string" && task.deepLink.startsWith("/app") ? task.deepLink : undefined;
  switch (String(task?.linkType || "").toUpperCase()) {
    case "NOTE":
      return {
        label: "Open note",
        href: task.linkId ? `/app/academics?noteId=${encodeURIComponent(task.linkId)}` : "/app/academics",
      };
    case "QUIZ":
      return { label: "Take quiz", href: "/app/academics?tab=QUIZZES" };
    case "DRILL":
      return { label: "Start drill", switchToDrills: true };
    case "EXAM_TOPIC":
      return { label: "Practise topic", href: "/app/exam-tracks" };
    case "PAST_QUESTION":
      return { label: "Open paper", href: "/app/past-questions" };
    default:
      if (deepLink) return { label: "Open", href: deepLink };
      if (task?.noteId) {
        return {
          label: "Open note",
          href: `/app/academics?noteId=${encodeURIComponent(task.noteId)}`,
        };
      }
      return { label: "Practice", switchToDrills: true };
  }
}

function PlannerAndDrillsContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { badgeTextFor } = usePremiumStudyAccess();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const userId = user?.id || "";
  const isIndependent = !user?.schoolId;
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [tab, setTab] = useState<"PLANNER" | "DRILLS" | "REPORT">("PLANNER");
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
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);

  // Smart plan: study-now, rebuild, catch-up
  const [studyNowMinutes, setStudyNowMinutes] = useState<15 | 30 | 60 | null>(null);
  const [studyNowPick, setStudyNowPick] = useState(0);
  const [rebuilding, setRebuilding] = useState(false);
  const [catchingUp, setCatchingUp] = useState(false);
  const [focusHint, setFocusHint] = useState<string | null>(null);
  const focusRef = useRef<HTMLDivElement | null>(null);
  const [planSubjectsText, setPlanSubjectsText] = useState("");

  // Active Drill Session
  const [drillSession, setDrillSession] = useState<any>(null);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillStartAt, setDrillStartAt] = useState(0);
  const [drillResults, setDrillResults] = useState<Array<boolean | null>>([]);
  const [drillSummary, setDrillSummary] = useState<any>(null);
  const [drillReveal, setDrillReveal] = useState(false);
  const [drillFillInput, setDrillFillInput] = useState("");
  const [submittingDrill, setSubmittingDrill] = useState(false);
  const [startingDrill, setStartingDrill] = useState(false);
  const [startingDrillLabel, setStartingDrillLabel] = useState<string | null>(null);
  const [drillPicked, setDrillPicked] = useState<{
    correct: boolean;
    pickedOpt?: number;
  } | null>(null);

  // Weekly Report
  const reportCardRef = useRef<HTMLDivElement | null>(null);
  const [reportWeek, setReportWeek] = useState<string | null>(null);
  const [parentEmail, setParentEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);

  // Pages stay alive between visits (cacheComponents): this re-runs each time the page is shown
  // again or the link changes, so every "Fix it" / deep link is applied, not only the first one.
  useEffect(() => {
    if (!searchParams.toString()) return;
    const pTab = String(searchParams.get("tab") || "").toUpperCase();
    if (pTab === "DRILLS" || pTab === "REPORT" || pTab === "PLANNER") {
      setTab(pTab as "PLANNER" | "DRILLS" | "REPORT");
    }
    const pTopic = searchParams.get("topic");
    const pSubject = searchParams.get("subject");
    if (searchParams.get("focus") === "1") {
      setFocusHint(pTopic || null);
      setTimeout(() => focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    } else if (pTopic) {
      setFocusTopic({ subjectKey: pSubject || "GENERAL", topic: pTopic });
      if (!pTab) setTab("DRILLS");
    }
  }, [searchParams]);


  const { data: adaptive, refetch: refetchAdaptive } = useQuery({
    queryKey: ["web", "planner", "adaptive"],
    queryFn: () => plannerApi.adaptiveOverview(),
    enabled: Boolean(userId),
  });

  const {
    data: studyNow,
    isFetching: loadingStudyNow,
    isError: studyNowError,
    refetch: refetchStudyNow,
  } = useQuery({
    queryKey: ["web", "planner", "study-now", studyNowMinutes],
    queryFn: () => adaptivePlanApi.studyNow(studyNowMinutes as 15 | 30 | 60),
    enabled: Boolean(userId && studyNowMinutes),
    staleTime: 60_000,
  });

  const { data: courses = [], refetch: refetchCourses } = useQuery({
    queryKey: ["web", "planner", "courses", userId],
    queryFn: () => plannerApi.getCourses(userId),
    enabled: Boolean(userId),
  });
  // "My Courses" (same as the app): used when a plan is generated without notes or typed subjects.
  const [newCourse, setNewCourse] = useState("");
  const [savingCourse, setSavingCourse] = useState(false);
  const COURSE_COLORS = ["#6366f1", "#10b981", "#ec4899", "#06b6d4", "#f59e0b", "#8b5cf6"];
  const handleAddCourse = async () => {
    const code = newCourse.trim();
    if (!code || !userId || savingCourse) return;
    setSavingCourse(true);
    try {
      await plannerApi.addCourse(userId, code, COURSE_COLORS[courses.length % COURSE_COLORS.length]);
      setNewCourse("");
      await refetchCourses();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingCourse(false);
    }
  };
  const handleDeleteCourse = async (courseId: string) => {
    if (!userId) return;
    try {
      await plannerApi.deleteCourse(userId, courseId);
      await refetchCourses();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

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

  const {
    data: drillToday,
    isLoading: loadingDrillToday,
    refetch: refetchDrillToday,
  } = useQuery({
    queryKey: ["web", "drills", "today"],
    queryFn: () => drillsApi.today(),
    enabled: Boolean(userId),
  });

  const { data: progressData, isLoading: loadingProgress } = useQuery({
    queryKey: ["web", "drills", "progress"],
    queryFn: () => drillsApi.progress(),
    enabled: Boolean(userId) && tab === "DRILLS",
  });

  const {
    data: weeklyReport,
    isLoading: loadingWeeklyReport,
    isFetching: fetchingWeeklyReport,
    refetch: refetchWeeklyReport,
  } = useQuery({
    queryKey: ["web", "reports", "weekly", reportWeek],
    queryFn: () => drillsApi.weeklyReport(reportWeek),
    enabled: Boolean(userId) && tab === "REPORT",
  });

  useEffect(() => {
    if (weeklyReport?.parentEmail !== undefined) {
      setParentEmail(weeklyReport.parentEmail || "");
    }
  }, [weeklyReport?.parentEmail]);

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
    const typedSubjects = planSubjectsText
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (selectedNoteIds.length === 0 && typedSubjects.length === 0 && courses.length === 0) {
      toast.error(
        userNotes.length > 0
          ? "Please select at least one note or type a subject to build your timetable from."
          : `Please type at least one ${isTertiary ? "course" : "subject"} to plan for.`,
      );
      return;
    }

    const parsedHours = parseInt(studyHoursRange.split("-")[0], 10) || 4;
    const selectedNoteTitles = userNotes
      .filter((n: any) => selectedNoteIds.includes(n.id))
      .map((n: any) => n.title);
    const subjectList =
      selectedNoteTitles.length > 0
        ? [...selectedNoteTitles, ...typedSubjects]
        : typedSubjects.length > 0
          ? typedSubjects
          : courses.map((c: any) => courseLabelOf(c)).filter(Boolean);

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
      setPlanSubjectsText("");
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
    if (rescheduling) return;
    setRescheduling(true);
    try {
      const res = await plannerApi.rescheduleMissed();
      toast.success(res.message || `Rescheduled ${res.moved ?? 0} missed tasks!`);
      await refetchAdaptive();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRescheduling(false);
    }
  };

  const refreshAfterPlanChange = async () => {
    void queryClient.invalidateQueries({ queryKey: ["web", "planner", "study-now"] });
    await Promise.all([refetchAdaptive(), refetchPlans()]);
  };

  const handleSmartRebuild = async () => {
    if (rebuilding) return;
    const okToGo = await confirmDialog({
      title: "Rebuild Study Plan?",
      message:
        "Rebuild your plan around your weakest topics, due reviews and exam date?\n\nCompleted tasks stay; upcoming tasks are replaced.",
      confirmLabel: "Rebuild Plan",
      variant: "primary",
    });
    if (!okToGo) return;
    setRebuilding(true);
    try {
      const res = await adaptivePlanApi.smartRebuild({});
      const first = res.firstTasks?.[0];
      toast.success(res.message, {
        description: first ? `First up: ${first.title} — ${formatShortDate(first.day)} ${first.time}` : undefined,
      });
      await refreshAfterPlanChange();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRebuilding(false);
    }
  };

  const handleCatchUp = async () => {
    if (catchingUp) return;
    setCatchingUp(true);
    try {
      const res = await adaptivePlanApi.catchUp();
      const extra = [
        res.merged.length ? `Merged: ${[...new Set(res.merged.map((m) => m.title))].slice(0, 3).join(", ")}` : "",
        res.dropped.length ? `Dropped (low priority): ${res.dropped.slice(0, 3).map((d) => d.title).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      toast.success(res.message, { description: extra || undefined });
      await refreshAfterPlanChange();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCatchingUp(false);
    }
  };

  const startFocus = (topic?: string | null) => {
    setFocusHint(topic || null);
    setTab("PLANNER");
    setTimeout(() => focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  };

  /** Open one session step: drills / focus stay on this page, the rest navigate. */
  const openStep = (step: SessionStep) => {
    if (step.type === "FOCUS") {
      startFocus(step.topic || step.subject);
      return;
    }
    if (step.type === "DRILL") {
      setTab("DRILLS");
      if (step.mode !== "daily" && step.topic && step.subjectKey) {
        setFocusTopic({ subjectKey: step.subjectKey, topic: step.topic });
      } else {
        void handleStartDailyDrill();
      }
      return;
    }
    const href = webHrefForStep(step);
    if (href) router.push(href);
  };

  const startSuggestion = (sg: StudyNowSuggestion) => {
    const first = sg.action.steps?.[0];
    if (first) {
      openStep(first);
      return;
    }
    if (sg.action.type === "FOCUS") {
      startFocus(sg.action.params?.topic || sg.action.params?.subject);
    } else if (sg.action.type === "DRILL") {
      openStep({
        type: "DRILL",
        mode: sg.action.params?.mode === "fix" ? "fix" : "daily",
        topic: sg.action.params?.topic,
        subjectKey: sg.action.params?.subjectKey,
        label: sg.title,
        minutes: sg.minutes,
      });
    } else {
      router.push(sg.action.webHref || "/app/planner");
    }
  };

  const openDrillSession = (session: any) => {
    const items = Array.isArray(session?.items) ? session.items : [];
    const total = items.length;
    const startAt = Math.min(Number(session?.answered || 0), total);

    setDrillReveal(false);
    setDrillFillInput("");
    setDrillPicked(null);

    if (session?.completedAt || (total > 0 && startAt >= total)) {
      const correct = Number(session?.correct || 0);
      setDrillSession(null);
      setDrillIdx(0);
      setDrillStartAt(0);
      setDrillResults([]);
      setDrillSummary({
        kind: session?.kind || "DAILY",
        correct,
        total,
        accuracy: total ? Math.round((correct / total) * 100) : 0,
        xp: correct * 10 + 10,
        streak: drillToday?.streak ?? 0,
        longestStreak: drillToday?.longestStreak ?? 0,
        topic: session?.topic,
        message: "You've already finished this drill! Nice work.",
      });
      return;
    }

    setDrillSession(session);
    setDrillIdx(startAt);
    setDrillStartAt(startAt);
    setDrillResults(Array.from({ length: total }, () => null));
    setDrillSummary(null);
  };

  const handleStartDailyDrill = async () => {
    if (startingDrill) return;
    if (drillToday?.session && !drillToday.session.completedAt && drillToday.session.answered > 0) {
      openDrillSession(drillToday.session);
      return;
    }
    setStartingDrill(true);
    setStartingDrillLabel("Daily Spark Drill");
    try {
      const res = await drillsApi.startToday();
      if (!res.session) {
        toast.info(res.message || "No drill items due right now.");
        return;
      }
      openDrillSession(res.session);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setStartingDrill(false);
      setStartingDrillLabel(null);
    }
  };

  const handleStartFixDrill = async (subjectKey: string, topic: string) => {
    if (startingDrill) return;
    setStartingDrill(true);
    setStartingDrillLabel(topic);
    try {
      const res = await drillsApi.startFix(subjectKey, topic);
      if (!res.session) {
        toast.info(res.message || "No fix drill items generated.");
        return;
      }
      setFocusTopic(null);
      openDrillSession(res.session);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setStartingDrill(false);
      setStartingDrillLabel(null);
    }
  };

  const handleAnswerDrill = async (correct: boolean, quality?: number) => {
    if (!drillSession || submittingDrill) return;
    const item = drillSession.items?.[drillIdx];
    if (!item) return;
    const total = drillSession.items?.length || 0;
    const currentIdx = drillIdx;
    setSubmittingDrill(true);
    try {
      const res = await drillsApi.answer(drillSession.id, {
        itemId: item.id,
        correct,
        ...(quality !== undefined ? { quality } : {}),
      });
      setDrillResults((prev) => {
        const next = [...prev];
        next[currentIdx] = correct;
        return next;
      });
      setDrillReveal(false);
      setDrillFillInput("");
      setDrillPicked(null);

      if (res.completed || (typeof res.answered === "number" && res.answered >= total) || currentIdx + 1 >= total) {
        const correctCount = Number(res.correct ?? 0);
        const totalCount = Number(res.total ?? total);
        setDrillSummary(
          res.summary || {
            kind: drillSession.kind,
            correct: correctCount,
            total: totalCount,
            accuracy: totalCount ? Math.round((correctCount / totalCount) * 100) : 0,
            xp: correctCount * 10 + 10,
            streak: drillToday?.streak ?? 0,
            longestStreak: drillToday?.longestStreak ?? 0,
            topic: drillSession.topic,
            message: "Nice work, keep the streak alive!",
          },
        );
        setDrillSession(null);
        await refetchDrillToday();
        void queryClient.invalidateQueries({ queryKey: ["web", "drills", "progress"] });
        void queryClient.invalidateQueries({ queryKey: ["web", "reports", "weekly"] });
        void queryClient.invalidateQueries({ queryKey: ["web", "student", "weekly-report"] });
      } else {
        const nextIdx =
          typeof res.answered === "number"
            ? Math.min(res.answered, total - 1)
            : Math.min(currentIdx + 1, total - 1);
        setDrillIdx(nextIdx);
      }
    } catch (err) {
      const msg = extractWebApiError(err);
      if (msg.toLowerCase().includes("in order")) {
        try {
          const fresh = await drillsApi.getSession(drillSession.id);
          if (fresh?.session) {
            openDrillSession(fresh.session);
            toast.info("Synced your drill progress to the current question.");
            return;
          }
        } catch {
          // fall through to error toast
        }
      }
      toast.error(msg);
    } finally {
      setSubmittingDrill(false);
    }
  };

  const handleDownloadWeeklyImage = async () => {
    if (!reportCardRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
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
            Stay on track with a smart plan that adapts, focus sessions, daily drills &amp; weekly reports.
          </p>
        </div>

        <div data-tour="planner-tabs" className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {[
            { id: "PLANNER" as const, label: "Study Planner & Timer" },
            { id: "DRILLS" as const, label: "Daily Drills" },
            { id: "REPORT" as const, label: "Weekly Report" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${tab === t.id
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
            {/* What should I study now? */}
            <div data-tour="planner-study-now" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Compass className="h-4 w-4 text-indigo-500" />
                  What should I study now?
                </p>
                <div className="flex gap-1.5">
                  {([15, 30, 60] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setStudyNowPick(0);
                        if (studyNowMinutes === m) void refetchStudyNow();
                        setStudyNowMinutes(m);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${studyNowMinutes === m
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                if (!studyNowMinutes) {
                  return (
                    <p className="text-xs text-slate-500">
                      Pick how much time you have and we&apos;ll choose the single best thing to do.
                    </p>
                  );
                }
                if (loadingStudyNow && !studyNow) {
                  return (
                    <p className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Finding the best next step...
                    </p>
                  );
                }
                const options: StudyNowSuggestion[] = studyNow
                  ? [studyNow.suggestion, ...(studyNow.alternatives || [])].filter(Boolean)
                  : [];
                if (studyNowError || !options.length) {
                  return (
                    <button type="button" onClick={() => void refetchStudyNow()} className="text-xs text-slate-500 underline cursor-pointer">
                      Couldn&apos;t load a suggestion. Try again.
                    </button>
                  );
                }
                const pickIdx = Math.min(studyNowPick, options.length - 1);
                const current = options[pickIdx];
                return (
                  <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">{current.title}</p>
                        <p className="text-indigo-700 dark:text-indigo-300">{current.reason}</p>
                        {current.action.steps && current.action.steps.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {current.action.steps.map((st) => st.label).join(" → ")}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => startSuggestion(current)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        Start · {current.minutes} min
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {options.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Or instead:</span>
                        {options.map((o, i) =>
                          i === pickIdx ? null : (
                            <button
                              key={`${o.kind}-${i}`}
                              type="button"
                              onClick={() => setStudyNowPick(i)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-300 cursor-pointer"
                            >
                              {o.title} · {o.minutes}m
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Today's Adaptive Overview */}
            <div data-tour="planner-today" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-4">
              {adaptive?.plan &&
                adaptive.plan.daysToExam !== null &&
                adaptive.plan.daysToExam !== undefined && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 p-3.5 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
                        <Calendar className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-extrabold text-sm text-indigo-900 dark:text-indigo-100">
                          {adaptive.plan.daysToExam === 0
                            ? "Exam is today!"
                            : adaptive.plan.daysToExam < 0
                              ? "Exam passed"
                              : `${adaptive.plan.daysToExam} ${adaptive.plan.daysToExam === 1 ? "day" : "days"
                              } to ${adaptive.plan.planName || "Exam"}`}
                        </p>
                        {adaptive.plan.examDay && (
                          <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                            Exam date: {formatShortDate(adaptive.plan.examDay)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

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
              </div>

              {adaptive?.week && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(2, adaptive.week.percent || 0))}%` }}
                  />
                </div>
              )}

              {adaptive?.catchUpSuggested && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-3.5 text-xs">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="flex items-center gap-1.5 font-extrabold text-rose-800 dark:text-rose-200">
                      <TrendingUp className="h-4 w-4" />
                      You&apos;re {adaptive.missedDays || 1} {(adaptive.missedDays || 1) === 1 ? "day" : "days"} behind
                    </p>
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">
                      Catch up fits all {adaptive.missedCount} missed {adaptive.missedCount === 1 ? "task" : "tasks"} into the days left
                      {adaptive.plan?.daysToExam > 0 ? ` before your exam (${adaptive.plan.daysToExam} days)` : ""}: weak topics stay,
                      duplicates merge, low-priority work is shortened.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={catchingUp}
                      onClick={() => void handleCatchUp()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
                    >
                      {catchingUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                      {catchingUp ? "Catching up..." : "Catch up"}
                    </button>
                    {!adaptive.catchUpFree && badgeTextFor("smart_reschedule") && (
                      <PremiumLimitBadge text={badgeTextFor("smart_reschedule")!} />
                    )}
                  </div>
                </div>
              )}

              {(adaptive?.missedCount ?? 0) > 0 && !adaptive?.catchUpSuggested && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/10 p-3.5 text-xs">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-extrabold text-amber-800 dark:text-amber-200">
                      {adaptive.missedCount} missed{" "}
                      {adaptive.missedCount === 1 ? "task" : "tasks"}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      {(adaptive.needsAttentionCount ?? 0) > 0
                        ? `${adaptive.needsAttentionCount} already moved 3 times — study them soon.`
                        : adaptive.autoReschedule
                          ? "Auto-reschedule is on (nightly). Or move them now."
                          : "Move them into your open slots over the next few days."}
                    </p>
                  </div>
                  {(adaptive.reschedulableCount ?? adaptive.missedCount) > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={rescheduling}
                        onClick={() => void handleReschedule()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${rescheduling ? "animate-spin" : ""}`} />
                        {rescheduling ? "Rescheduling..." : "Move now"}
                      </button>
                      {badgeTextFor("smart_reschedule") && (
                        <PremiumLimitBadge text={badgeTextFor("smart_reschedule")!} />
                      )}
                    </div>
                  )}
                </div>
              )}

              {(adaptive?.todayTasks || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No tasks scheduled for today yet. Generate an AI study plan on the right!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {adaptive.todayTasks.map((task: any) => {
                    const action = taskActionInfo(task);
                    const steps = stepsOf(task);
                    const movedDate = task.rescheduledFrom || task.movedFrom;
                    const meta = [
                      task.timeLabel,
                      task.durationMinutes ? `${task.durationMinutes} min` : null,
                      task.courseCode,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <div
                        key={task.id}
                        className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 text-xs space-y-2"
                      >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleAdaptiveTask(task)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                        >
                          <CheckCircle2
                            className={`h-5 w-5 shrink-0 ${task.completed ? "text-emerald-500" : "text-slate-300"
                              }`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`font-bold ${task.completed
                                  ? "line-through text-slate-400"
                                  : "text-slate-900 dark:text-white"
                                  }`}
                              >
                                {task.linkMeta?.sessionTitle || task.topic || task.title}
                              </p>
                              {(task.rescheduled || movedDate) && (
                                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                                  Moved{movedDate ? ` from ${formatShortDate(movedDate)}` : ""}
                                  {(task.rescheduleCount ?? 0) > 1
                                    ? ` (${task.rescheduleCount}×)`
                                    : ""}
                                </span>
                              )}
                            </div>
                            {meta && <p className="text-slate-500">{meta}</p>}
                            {task.linkMeta?.reason && (
                              <p className={`text-[11px] font-semibold ${task.linkMeta?.weak ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}>
                                {task.linkMeta.reason}
                              </p>
                            )}
                          </div>
                        </button>

                        {steps.length > 0 ? null : action.switchToDrills ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTab("DRILLS");
                              void handleStartDailyDrill();
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                          >
                            {action.label}
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        ) : (
                          <Link
                            href={action.href || "/app/academics"}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                          >
                            {action.label}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                      {steps.length > 0 && !task.completed && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-8">
                          {steps.map((st, i) => (
                            <React.Fragment key={`${task.id}-${i}`}>
                              {i > 0 && <ArrowRight className="h-3 w-3 text-slate-300" />}
                              <button
                                type="button"
                                title={st.label}
                                onClick={() => openStep(st)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-2 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                              >
                                {st.type === "FOCUS" ? <Timer className="h-3 w-3" /> : st.type === "DRILL" ? <Zap className="h-3 w-3" /> : <BookOpen className="h-3 w-3" />}
                                {STEP_NAME[st.type] || st.type} {st.minutes}m
                              </button>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                      </div>
                    );
                  })}
                </div>
              )}

              {(adaptive?.plan || adaptive?.smartRebuildAvailable) && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={rebuilding}
                    onClick={() => void handleSmartRebuild()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-violet-500 disabled:opacity-60 cursor-pointer"
                  >
                    {rebuilding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitBranch className="h-3.5 w-3.5" />}
                    {rebuilding ? "Rebuilding..." : "Rebuild my plan around my weak topics"}
                  </button>
                  {badgeTextFor("smart_plan") && <PremiumLimitBadge text={badgeTextFor("smart_plan")!} />}
                </div>
              )}

              <Link
                href="/app/past-questions"
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 py-3 text-xs hover:border-indigo-300 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-indigo-500 shrink-0" />
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      Past questions
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Scan a paper &amp; see topic frequency
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
              </Link>
            </div>

            {/* Subjects hub */}
            <Link
              href="/app/subjects"
              className="flex items-center justify-between gap-3 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs text-xs hover:border-indigo-300 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15">
                  <Library className="h-5 w-5 text-indigo-600 dark:text-indigo-300" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {isTertiary ? "My courses" : "My subjects"}
                  </p>
                  <p className="text-[11px] text-slate-500">Exam dates, weekly goals and readiness per subject</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
            </Link>

            {/* My Courses (same as the app) */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs space-y-3 text-xs">
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">My Courses</p>
                <p className="text-[11px] text-slate-500">Used when you generate a plan without picking notes or typing subjects.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {courses.length === 0 && <p className="text-slate-400">No courses yet.</p>}
                {courses.map((c: any) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-bold"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color || "#6366f1" }} />
                    {courseLabelOf(c)}
                    <button
                      type="button"
                      onClick={() => void handleDeleteCourse(c.id)}
                      aria-label={`Remove ${courseLabelOf(c)}`}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value.slice(0, 40))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleAddCourse();
                  }}
                  placeholder={isTertiary ? "e.g. MTH 101" : "e.g. Biology"}
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => void handleAddCourse()}
                  disabled={!newCourse.trim() || savingCourse}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {savingCourse ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Add Course
                </button>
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
                                              className={`font-semibold ${t.completed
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
                                            className={`h-4 w-4 shrink-0 ${t.completed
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
            {/* Focus timer */}
            <div ref={focusRef} data-tour="planner-focus" className="space-y-2 scroll-mt-24">
              {focusHint && (
                <p className="rounded-xl bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Start a focus session for: {focusHint}
                </p>
              )}
              <FocusTimerPanel />
            </div>

            {/* Generate AI Study Plan (matching all mobile customizations) */}
            <form
              data-tour="planner-generate"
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
                        className={`rounded-xl py-2 font-bold cursor-pointer transition-colors ${durationDays === days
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

              {/* Subjects to plan (typed) */}
              <div>
                <label className="mb-1 block font-semibold">
                  {isTertiary ? "Courses" : "Subjects"} to plan{" "}
                  <span className="font-normal text-slate-400">(comma separated, optional if you pick notes)</span>
                </label>
                <input
                  value={planSubjectsText}
                  onChange={(e) => setPlanSubjectsText(e.target.value)}
                  placeholder={
                    courses.length > 0
                      ? courses.map((c: any) => courseLabelOf(c)).filter(Boolean).slice(0, 4).join(", ")
                      : isTertiary
                        ? "e.g. MTH 101, BIO 101"
                        : "e.g. Biology, Mathematics"
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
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
                          className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left cursor-pointer ${picked
                            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold"
                            : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                            }`}
                        >
                          <span className="truncate">{n.title}</span>
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${picked ? "text-indigo-600" : "text-slate-300"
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
                      className={`rounded-xl py-2 font-bold cursor-pointer ${studyHoursRange === hrs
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
                        className={`h-5 w-9 rounded-full p-0.5 transition-colors flex items-center ${on ? "bg-indigo-600 justify-end" : "bg-slate-300 dark:bg-slate-700 justify-start"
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
            <div
              ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-500/10 p-4 text-xs"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-500">
                  Fix-it drill · {prettySubject(focusTopic.subjectKey)}
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-indigo-900 dark:text-indigo-100">
                  {focusTopic.topic}
                </p>
                <p className="mt-0.5 text-indigo-600 dark:text-indigo-300">
                  A short drill on just this weak topic to raise your readiness.
                </p>
                {badgeTextFor("topic_fix") && (
                  <div className="mt-1.5">
                    <PremiumLimitBadge text={badgeTextFor("topic_fix")!} />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={startingDrill}
                  onClick={() => void handleStartFixDrill(focusTopic.subjectKey, focusTopic.topic)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  {startingDrill && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {startingDrill ? "Preparing Drill..." : "Practice This Topic"}
                </button>
                <button
                  type="button"
                  disabled={startingDrill}
                  onClick={() => setFocusTopic(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {startingDrill && !drillSession ? (
            <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 shadow-md text-center space-y-3">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-600" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {startingDrillLabel && startingDrillLabel !== "Daily Spark Drill"
                  ? `Preparing "${startingDrillLabel}" drill...`
                  : "Preparing your Spark Drill..."}
              </h2>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Gathering and generating your 5 practice questions. This usually takes a few seconds.
              </p>
            </div>
          ) : drillSession && currentDrillItem ? (() => {
            const totalItems = drillSession.items?.length || 1;
            const isLastQuestion = drillIdx + 1 >= totalItems;
            const qType = String(currentDrillItem.question?.type || "MCQ").toUpperCase();
            return (
              <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-md space-y-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDrillSession(null)}
                    className="inline-flex items-center gap-1 font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Exit
                  </button>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 truncate">
                    {drillSession.kind === "FIX_TOPIC"
                      ? `Fix: ${drillSession.topic || currentDrillItem.topic}`
                      : "Daily Spark Drill"}
                  </span>
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-mono font-bold text-slate-500">
                    {drillIdx + 1} / {totalItems}
                  </span>
                </div>

                {/* Progress dots matching mobile drill.tsx */}
                <div className="flex items-center justify-center gap-1.5">
                  {Array.from({ length: totalItems }).map((_, i) => {
                    const r = drillResults[i];
                    const dotClass =
                      r === true
                        ? "w-2 bg-emerald-500"
                        : r === false
                          ? "w-2 bg-rose-500"
                          : i === drillIdx
                            ? "w-6 bg-indigo-600"
                            : i < drillStartAt
                              ? "w-2 bg-slate-400/60"
                              : "w-2 bg-slate-200 dark:bg-slate-700";
                    return (
                      <span
                        key={i}
                        className={`h-2 rounded-full transition-all ${dotClass}`}
                      />
                    );
                  })}
                </div>

                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {currentDrillItem.subject} · {currentDrillItem.topic}
                </p>

                {qType === "FLASHCARD" ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setDrillReveal((r) => !r)}
                      className="w-full min-h-[180px] rounded-2xl border-2 border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/50 dark:bg-indigo-950/30 p-6 text-center cursor-pointer flex flex-col items-center justify-center gap-2"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                        {drillReveal ? "Answer" : "Flashcard Front · Tap to Flip"}
                      </span>
                      <p className="text-base font-bold text-slate-900 dark:text-white">
                        {drillReveal
                          ? currentDrillItem.question?.answer || currentDrillItem.question?.explanation
                          : currentDrillItem.question?.prompt}
                      </p>
                      {drillReveal &&
                        currentDrillItem.question?.answer &&
                        currentDrillItem.question?.explanation && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                            {currentDrillItem.question.explanation}
                          </p>
                        )}
                    </button>
                    {drillReveal && (
                      <div className="space-y-2">
                        <p className="text-center text-xs font-semibold text-slate-500">
                          How well did you know it?
                        </p>
                        <div className="grid grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            disabled={submittingDrill}
                            onClick={() => void handleAnswerDrill(false, 1)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-500/10 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Not yet
                          </button>
                          <button
                            type="button"
                            disabled={submittingDrill}
                            onClick={() => void handleAnswerDrill(true, 3)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-500/10 py-2.5 text-xs font-bold text-amber-700 dark:text-amber-300 disabled:opacity-50 cursor-pointer"
                          >
                            Almost
                          </button>
                          <button
                            type="button"
                            disabled={submittingDrill}
                            onClick={() => void handleAnswerDrill(true, 5)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Knew it
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : qType === "FILL" ? (
                  <div className="space-y-4">
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {currentDrillItem.question?.prompt}
                    </p>
                    <input
                      value={drillFillInput}
                      disabled={Boolean(drillPicked)}
                      onChange={(e) => setDrillFillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !drillPicked && drillFillInput.trim()) {
                          e.preventDefault();
                          setDrillPicked({
                            correct: looseMatch(
                              drillFillInput,
                              String(currentDrillItem.question?.answer || ""),
                            ),
                          });
                        }
                      }}
                      placeholder="Type your answer..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm"
                    />
                    {!drillPicked ? (
                      <button
                        type="button"
                        disabled={!drillFillInput.trim()}
                        onClick={() =>
                          setDrillPicked({
                            correct: looseMatch(
                              drillFillInput,
                              String(currentDrillItem.question?.answer || ""),
                            ),
                          })
                        }
                        className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                      >
                        Check Answer
                      </button>
                    ) : (
                      <div className="space-y-3">
                        <div
                          className={`rounded-xl border p-3 text-xs ${drillPicked.correct
                            ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                            : "border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                            }`}
                        >
                          <p className="font-bold">
                            {drillPicked.correct
                              ? "Spot on! 🎉"
                              : `Expected Answer: ${currentDrillItem.question?.answer}`}
                          </p>
                          {currentDrillItem.question?.explanation && (
                            <p className="mt-1">{currentDrillItem.question.explanation}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={submittingDrill}
                            onClick={() => void handleAnswerDrill(drillPicked.correct)}
                            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                          >
                            {submittingDrill
                              ? "Saving..."
                              : isLastQuestion
                                ? "Finish Drill"
                                : "Next Question"}
                          </button>
                          {!drillPicked.correct && (
                            <button
                              type="button"
                              disabled={submittingDrill}
                              onClick={() => void handleAnswerDrill(true, 4)}
                              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300 disabled:opacity-50 cursor-pointer"
                            >
                              I meant that (count as correct)
                            </button>
                          )}
                        </div>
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
                        (qType === "TRUE_FALSE" ? ["True", "False"] : [])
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
                            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-xs sm:text-sm font-medium transition-colors cursor-pointer ${drillPicked
                              ? isCorrect
                                ? "border-emerald-500 bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300"
                                : isPicked
                                  ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : "border-slate-200 dark:border-slate-800 opacity-60"
                              : "border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10"
                              }`}
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/25 text-xs font-extrabold">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <span className="flex-1">{opt}</span>
                            {drillPicked && isCorrect && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            )}
                            {drillPicked && isPicked && !isCorrect && (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {drillPicked && (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-1">
                          <p
                            className={`font-extrabold ${drillPicked.correct
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                              }`}
                          >
                            {drillPicked.correct
                              ? "Correct!"
                              : "Not quite. This one will come back soon."}
                          </p>
                          {currentDrillItem.question?.explanation && (
                            <p className="text-slate-600 dark:text-slate-300">
                              {currentDrillItem.question.explanation}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={submittingDrill}
                          onClick={() => void handleAnswerDrill(drillPicked.correct)}
                          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                        >
                          {submittingDrill
                            ? "Saving..."
                            : isLastQuestion
                              ? "Finish Drill"
                              : "Next Question"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })() : drillSummary ? (
            <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-md text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Award className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {drillSummary.kind === "FIX_TOPIC" && drillSummary.topic
                    ? `"${drillSummary.topic}" complete!`
                    : "Daily Drill Complete!"}
                </h2>
                {drillSummary.message && (
                  <p className="text-sm text-slate-500 dark:text-slate-300">
                    {drillSummary.message}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                  <p className="text-slate-400 font-bold">Score</p>
                  <p className="mt-1 text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                    {drillSummary.correct}/{drillSummary.total}
                  </p>
                  <p className="text-[11px] text-slate-500">{drillSummary.accuracy}%</p>
                </div>
                <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                  <p className="text-slate-400 font-bold">XP Earned</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    +{drillSummary.xp}
                  </p>
                  <p className="text-[11px] text-slate-500">Added to profile</p>
                </div>
                <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                  <p className="text-slate-400 font-bold">Streak</p>
                  <p className="mt-1 text-lg font-extrabold text-amber-600 dark:text-amber-400">
                    {drillSummary.streak ?? drillToday?.streak ?? 0}d
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {drillSummary.isNewBest
                      ? "New best!"
                      : drillSummary.longestStreak
                        ? `Best ${drillSummary.longestStreak}d`
                        : "Keep going!"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTab("REPORT")}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  View Weekly Report
                </button>
                <button
                  type="button"
                  onClick={() => setDrillSummary(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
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
                  {loadingDrillToday && !drillToday
                    ? "Checking today's drill..."
                    : drillToday?.doneToday
                      ? "Today's Drill Completed!"
                      : drillToday?.session && !drillToday.session.completedAt && drillToday.session.answered > 0
                        ? `${drillToday.session.answered} of ${drillToday.session.total || drillToday.session.items?.length || 5} Answered`
                        : `${drillToday?.dueCount ?? 0} Questions Due for Review`}
                </h2>
                <p className="text-xs text-indigo-100">
                  {loadingDrillToday && !drillToday
                    ? "Loading your due review deck and streak..."
                    : drillToday?.doneToday
                      ? "Great job keeping your streak alive. Drill weak topics on the right anytime."
                      : "5 spaced-repetition questions tailored from your notes, quizzes & exam tracks."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {loadingDrillToday && !drillToday ? (
                    <span className="inline-flex items-center gap-2 rounded-xl bg-white/20 px-4 py-2.5 text-xs font-bold text-white">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading...
                    </span>
                  ) : drillToday?.session && !drillToday.session.completedAt && drillToday.session.answered > 0 ? (
                    <button
                      type="button"
                      onClick={() => openDrillSession(drillToday.session)}
                      className="rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 cursor-pointer"
                    >
                      Resume Daily Drill ({drillToday.session.answered}/{drillToday.session.total || drillToday.session.items?.length || 5})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={startingDrill}
                      onClick={() => void handleStartDailyDrill()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                      {startingDrill && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {startingDrill
                        ? "Preparing..."
                        : drillToday?.doneToday
                          ? "View Today's Summary"
                          : "Start Daily Drill"}
                    </button>
                  )}
                  {badgeTextFor("spark_drill") && (
                    <PremiumLimitBadge text={badgeTextFor("spark_drill")!} />
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Weak Topics to Fix
                    </p>
                    {progressData?.readiness !== undefined && progressData?.readiness !== null && (
                      <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                        {progressData.readiness}% Readiness
                      </span>
                    )}
                  </div>
                  {badgeTextFor("topic_fix") && (
                    <PremiumLimitBadge text={badgeTextFor("topic_fix")!} />
                  )}
                </div>
                {loadingProgress && !progressData ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                    <span>Loading your weak topics...</span>
                  </div>
                ) : (progressData?.subjects || []).length === 0 ? (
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
                        <div className="min-w-0">
                          <p className="font-bold truncate">{sub.subject}</p>
                          <p className="text-slate-500">Readiness: {sub.readiness}%</p>
                        </div>
                        {sub.weakest?.[0] && (
                          <button
                            type="button"
                            disabled={startingDrill}
                            onClick={() =>
                              void handleStartFixDrill(sub.subjectKey, sub.weakest[0].topic)
                            }
                            className="shrink-0 rounded-lg bg-rose-500/15 px-3 py-1.5 font-bold text-rose-600 dark:text-rose-300 disabled:opacity-50 cursor-pointer"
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

      {tab === "REPORT" && (() => {
        if (loadingWeeklyReport && !weeklyReport) {
          return (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 space-y-2">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-500" />
              <p className="font-bold text-slate-700 dark:text-slate-200">
                Loading your weekly study report...
              </p>
            </div>
          );
        }
        const s = weeklyReport?.stats || weeklyReport || {};
        const weekRangeText =
          s?.weekStart && s?.weekEnd
            ? `${formatWeekRange(s.weekStart, s.weekEnd)}${weeklyReport?.isCurrentWeek ? " · so far" : ""}`
            : weeklyReport?.weekLabel || "This Week";
        const weakestList: any[] = Array.isArray(s?.weakest) ? s.weakest : [];
        const bi = s?.biggestImprovement;
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs max-w-3xl">
              <button
                type="button"
                disabled={!weeklyReport?.previousWeek || fetchingWeeklyReport}
                onClick={() => setReportWeek(weeklyReport?.previousWeek || null)}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous Week
              </button>
              <span className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                {fetchingWeeklyReport && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                )}
                {weekRangeText}
              </span>
              <button
                type="button"
                disabled={!weeklyReport?.nextWeek || fetchingWeeklyReport}
                onClick={() => setReportWeek(weeklyReport?.nextWeek || null)}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 disabled:opacity-40 cursor-pointer"
              >
                Next Week
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {fetchingWeeklyReport ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 space-y-2">
                <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-500" />
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  Loading weekly report...
                </p>
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-4">
                <div
                  ref={reportCardRef}
                className="rounded-3xl bg-gradient-to-br from-[#1e1b4b] via-[#312e81] to-[#4f46e5] p-6 text-white shadow-xl space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                      StudentSpark Weekly Report · {weekRangeText}
                    </p>
                    <h2 className="mt-1 text-xl font-extrabold">
                      {s?.headline || "Weekly Study Summary"}
                    </h2>
                  </div>
                  <img
                    src="/logo/adaptive-icon.png"
                    alt="StudentSpark"
                    className="h-10 w-10 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Studied</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {formatMinutes(Number(s?.studyMinutes ?? 0))}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Days Active</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {s?.activeDays ?? 0}/7
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Quizzes</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {s?.quizzesTaken ?? 0}
                    </p>
                    <p className="text-[11px] text-indigo-200">
                      {s?.quizAvg !== null && s?.quizAvg !== undefined
                        ? `${s.quizAvg}% avg`
                        : "none yet"}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Spark Drills</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {s?.drillsDone ?? 0}
                    </p>
                    {s?.drillAccuracy !== null && s?.drillAccuracy !== undefined && (
                      <p className="text-[11px] text-indigo-200">{s.drillAccuracy}% acc</p>
                    )}
                  </div>
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Day Streak</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {s?.streak ?? 0}d
                    </p>
                    {Number(s?.longestStreak ?? 0) > 0 && (
                      <p className="text-[11px] text-indigo-200">
                        Best {s.longestStreak}d
                      </p>
                    )}
                  </div>
                  <div className="rounded-2xl bg-white/15 p-3">
                    <p className="text-indigo-200">Topics Mastered</p>
                    <p className="mt-1 text-xl font-extrabold">
                      {s?.topicsMastered ?? 0}
                    </p>
                  </div>
                </div>

                {bi && (
                  <div className="rounded-2xl bg-white/10 p-3 text-xs font-semibold">
                    📈 Biggest jump:{" "}
                    {typeof bi === "object"
                      ? `${bi.topic} (${bi.from}% → ${bi.to}%)`
                      : String(bi)}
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

              {/* Details Breakdown Card matching mobile weekly-report.tsx */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5 text-xs">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Details
                </p>
                {[
                  {
                    label: "Study plan tasks done",
                    value: `${s?.tasksCompleted ?? 0} (${formatMinutes(
                      s?.minutesBreakdown?.tasks ?? 0,
                    )})`,
                  },
                  {
                    label: "Quiz time",
                    value: formatMinutes(s?.minutesBreakdown?.quizzes ?? 0),
                  },
                  {
                    label: "Drill questions answered",
                    value: `${s?.drillAnswered ?? 0}${s?.drillAccuracy !== null && s?.drillAccuracy !== undefined
                      ? ` · ${s.drillAccuracy}% correct`
                      : ""
                      }`,
                  },
                  { label: "Topics practised", value: String(s?.topicsPractised ?? 0) },
                  { label: "Topics improved", value: String(s?.topicsImproved ?? 0) },
                  { label: "Topics mastered (80%+)", value: String(s?.topicsMastered ?? 0) },
                  {
                    label: "Longest streak",
                    value: `${s?.longestStreak ?? 0} day${Number(s?.longestStreak ?? 0) === 1 ? "" : "s"
                      }`,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 py-1.5 last:border-b-0"
                  >
                    <span className="text-slate-500">{row.label}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4 text-xs self-start">
              {/* Focus Next Week (weakest array) */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    Focus next week
                  </span>
                  {weakestList.length > 0 && (
                    <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-300">
                      {weakestList.length}
                    </span>
                  )}
                </div>
                {weakestList.length === 0 ? (
                  <p className="text-slate-500">
                    Great work — no weak topics flagged for this week!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {weakestList.map((w: any, idx: number) => (
                      <div
                        key={`${w.subjectKey || w.subject || idx}|${w.topic || idx}`}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 dark:border-slate-800 p-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {w.topic || w.subject}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {w.subject || w.subjectKey} · {w.score ?? w.accuracy ?? 0}%
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTab("DRILLS");
                            void handleStartFixDrill(
                              w.subjectKey || w.subject || "GENERAL",
                              w.topic || w.subject || "Topic",
                            );
                          }}
                          className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                        >
                          Fix it →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Parent Email Digest gated on canEmailParent */}
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Mail className="h-4 w-4 text-indigo-500" />
                  Send a copy to my parent
                </div>
                {weeklyReport?.canEmailParent === false ? (
                  <>
                    <p className="text-slate-500">
                      {isIndependent
                        ? "A personal-plan perk: your parent or guardian gets this report every Monday."
                        : "A personal-plan perk: your parent or guardian gets this report every Monday. School plans don't include it."}
                    </p>
                    <Link
                      href="/app/profile?tab=PLANS"
                      className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500"
                    >
                      See Personal Plans
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="text-slate-500">
                      Every Monday morning, your parent or guardian gets this report by
                      email.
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
                        disabled={savingEmail || !parentEmail.trim()}
                        onClick={async () => {
                          const trimmed = parentEmail.trim();
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                            toast.error("Please enter a valid email address.");
                            return;
                          }
                          setSavingEmail(true);
                          try {
                            const res = await drillsApi.saveParentEmail(trimmed);
                            toast.success(res.message || "Parent digest email saved!");
                            await refetchWeeklyReport();
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          } finally {
                            setSavingEmail(false);
                          }
                        }}
                        className="flex-1 rounded-xl bg-indigo-600 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
                      >
                        {savingEmail ? "Saving..." : "Save"}
                      </button>
                      {weeklyReport?.parentEmail && (
                        <button
                          type="button"
                          disabled={savingEmail}
                          onClick={async () => {
                            setSavingEmail(true);
                            try {
                              await drillsApi.saveParentEmail(null);
                              setParentEmail("");
                              toast.success("Parent email digest turned off.");
                              await refetchWeeklyReport();
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            } finally {
                              setSavingEmail(false);
                            }
                          }}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold text-rose-500 disabled:opacity-50 cursor-pointer"
                        >
                          Turn off
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}

/** "ELECTRICAL_ENGINEERING" -> "Electrical Engineering" (subject keys come straight from links). */
function prettySubject(key: string) {
  if (!key || key.toUpperCase() === "GENERAL") return "General";
  return key
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function StudentPlannerAndDrillsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Planner...</div>}>
      <PlannerAndDrillsContent />
    </Suspense>
  );
}
