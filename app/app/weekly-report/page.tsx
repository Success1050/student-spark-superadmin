"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Loader2,
  Mail,
  Printer,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { drillsApi } from "@/lib/api/student-core.api";
import { useWebAuthStore } from "@/store/web-auth.store";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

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

function formatWeekRange(start?: string | null, end?: string | null): string {
  if (!start || !end) return "This Week";
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m === 0) return "0m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r > 0 ? `${h}h ${r}m` : `${h}h`;
}

function StudentWeeklyReportContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const isIndependent = !user?.schoolId;
  const reportCardRef = useRef<HTMLDivElement>(null);
  const linkWeek = searchParams.get("week");
  const [selectedWeek, setSelectedWeek] = useState<string | null>(linkWeek);
  // Kept-alive page (cacheComponents): follow a new ?week= link instead of only the first one.
  const [seenLinkWeek, setSeenLinkWeek] = useState(linkWeek);
  if (linkWeek !== seenLinkWeek) {
    setSeenLinkWeek(linkWeek);
    if (linkWeek) setSelectedWeek(linkWeek);
  }
  const [parentEmail, setParentEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);

  const { data: report, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["web", "student", "weekly-report", selectedWeek || "current"],
    queryFn: () => drillsApi.weeklyReport(selectedWeek),
  });

  useEffect(() => {
    if (report?.parentEmail !== undefined) {
      setParentEmail(report.parentEmail || "");
    }
  }, [report?.parentEmail]);

  const stats = report?.stats || report || {};
  const tasksCompleted = Number(stats.tasksCompleted ?? 0);
  const studyMinutes = Number(stats.studyMinutes ?? stats.totalMinutes ?? 0);
  const drillAccuracy = Number(stats.drillAccuracy ?? 0);
  const longestStreak = Number(stats.longestStreak ?? 0);
  const activeDays = Number(stats.activeDays ?? 0);
  const topicsMastered = Number(stats.topicsMastered ?? 0);
  const weakest: any[] = Array.isArray(stats.weakest)
    ? stats.weakest
    : Array.isArray(report?.weakest)
      ? report.weakest
      : [];

  const handleSaveParentEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentEmail.trim()) return;
    setSavingEmail(true);
    try {
      await drillsApi.saveParentEmail(parentEmail.trim());
      toast.success("Weekly report email recipient saved!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleTurnOffEmail = async () => {
    setSavingEmail(true);
    try {
      await drillsApi.saveParentEmail(null);
      setParentEmail("");
      toast.success("Weekly parent email digest turned off.");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingEmail(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!reportCardRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(reportCardRef.current, { pixelRatio: 2 });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `StudentSpark-Weekly-Report-${report?.weekStart || "summary"}.png`;
      a.click();
    } catch (err) {
      toast.error("Could not export PNG report card.");
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/app"
        eyebrow="Learning Intelligence"
        title="Weekly Study Report"
        subtitle="Track study minutes, daily drill accuracy, mastered topics, and send automated digests to your parent/guardian."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-indigo-500" /> Save PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </button>
          </div>
        }
      />

      {/* Week Switcher matching mobile */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs">
        <button
          type="button"
          disabled={!report?.previousWeek || isFetching}
          onClick={() => report?.previousWeek && setSelectedWeek(report.previousWeek)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Previous Week
        </button>
        <div className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-white">
          {isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
          ) : (
            <Calendar className="h-4 w-4 text-indigo-500" />
          )}
          <span>
            {stats?.weekStart && stats?.weekEnd
              ? `${formatWeekRange(stats.weekStart, stats.weekEnd)}${report?.isCurrentWeek ? " · so far" : ""}`
              : report?.weekLabel || report?.weekStart || "This Week"}
          </span>
        </div>
        <button
          type="button"
          disabled={(!selectedWeek && !report?.nextWeek) || isFetching}
          onClick={() => setSelectedWeek(report?.nextWeek || null)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
        >
          Next Week <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {(isLoading && !report) || isFetching ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 space-y-2">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-500" />
          <p className="font-bold text-slate-700 dark:text-slate-200">
            Loading your weekly study report...
          </p>
        </div>
      ) : (
      <>
      <div ref={reportCardRef} className="space-y-4">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <KpiCard title="Tasks Completed" value={tasksCompleted} icon={Target} accent="indigo" />
          <KpiCard title="Study Time" value={formatMinutes(studyMinutes)} icon={BarChart3} accent="cyan" />
          <KpiCard title="Drill Accuracy" value={`${drillAccuracy}%`} icon={Award} accent="emerald" />
          <KpiCard title="Longest Streak" value={`${longestStreak}d`} icon={Flame} accent="amber" />
        </div>

        {(activeDays > 0 || topicsMastered > 0 || stats.biggestImprovement) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-400 font-bold">Days Active This Week</p>
              <p className="mt-1 text-lg font-extrabold text-indigo-600">{activeDays} / 7 days</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-400 font-bold">Topics Mastered</p>
              <p className="mt-1 text-lg font-extrabold text-emerald-600">{topicsMastered}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-slate-400 font-bold">Biggest Improvement</p>
              <p className="mt-1 text-sm font-extrabold text-amber-600 truncate">
                {typeof stats.biggestImprovement === "object" && stats.biggestImprovement
                  ? `${stats.biggestImprovement.topic} (${stats.biggestImprovement.from}% → ${stats.biggestImprovement.to}%)`
                  : stats.biggestImprovement || "Keep practicing!"}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs space-y-2">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Details</h2>
          {[
            {
              label: "Study plan tasks done",
              value: `${tasksCompleted} (${formatMinutes(Number(stats?.minutesBreakdown?.tasks ?? 0))})`,
            },
            {
              // Note quizzes, exam-track practice and finished mock exams all count here.
              label: "Quizzes & mock exams",
              value: `${stats?.quizzesTaken ?? 0}${
                stats?.quizAvg !== null && stats?.quizAvg !== undefined ? ` · ${stats.quizAvg}% average` : ""
              }`,
            },
            {
              label: "Quiz time",
              value: formatMinutes(Number(stats?.minutesBreakdown?.quizzes ?? 0)),
            },
            {
              label: "Focus timer",
              value: `${formatMinutes(Number(stats?.minutesBreakdown?.focus ?? 0))}${
                stats?.focusSessions ? ` · ${stats.focusSessions} session${stats.focusSessions === 1 ? "" : "s"}` : ""
              }`,
            },
            {
              label: "Drill questions answered",
              value: `${stats?.drillAnswered ?? 0}${
                stats?.drillAccuracy !== null && stats?.drillAccuracy !== undefined
                  ? ` · ${stats.drillAccuracy}% correct`
                  : ""
              }`,
            },
            { label: "Topics practised", value: String(stats?.topicsPractised ?? 0) },
            { label: "Topics improved", value: String(stats?.topicsImproved ?? 0) },
            { label: "Topics mastered (80%+)", value: String(topicsMastered) },
            { label: "Longest streak", value: `${longestStreak} day${longestStreak === 1 ? "" : "s"}` },
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 py-1.5 last:border-b-0"
            >
              <span className="text-slate-500">{row.label}</span>
              <span className="font-bold text-slate-900 dark:text-white">{row.value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Topics Needing Practice ({weakest.length})
          </h2>
          {weakest.length === 0 ? (
            <p className="text-slate-400">Great work — no weak topics flagged this week!</p>
          ) : (
            weakest.map((w: any, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 p-3"
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">{w.topic || w.subject}</p>
                  <p className="text-[11px] text-slate-400">{w.subject || w.subjectKey}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={`${w.accuracy ?? w.score ?? 0}%`} variant="rose" />
                  <Link
                    href={`/app/planner?tab=DRILLS&topic=${encodeURIComponent(w.topic || "")}&subject=${encodeURIComponent(w.subjectKey || w.subject || "")}`}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Fix it →
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSaveParentEmail}
          className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 self-start"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Mail className="h-4 w-4 text-indigo-500" />
              Auto-Send Weekly Digest to Parent / Guardian
            </h2>
            {report?.parentEmail && (
              <button
                type="button"
                disabled={savingEmail}
                onClick={() => void handleTurnOffEmail()}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Turn off
              </button>
            )}
          </div>
          <p className="text-slate-500">
            {report?.canEmailParent === false
              ? isIndependent
                ? "A personal-plan perk: your parent or guardian gets this report every Monday."
                : "A personal-plan perk: your parent or guardian gets this report every Monday. School plans don't include it."
              : "Configure your guardian's email to receive your automated weekly study digest every Monday."}
          </p>
          {report?.canEmailParent === false ? (
            <Link
              href="/app/profile?tab=PLANS"
              className="inline-flex w-full items-center justify-center rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500"
            >
              See Personal Plans
            </Link>
          ) : (
            <>
              <input
                type="email"
                required
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
                placeholder="guardian@email.com"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <button
                type="submit"
                disabled={savingEmail}
                onClick={() => void queryClient.invalidateQueries({ queryKey: ["web", "student", "weekly-report"] })}
                className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {savingEmail ? "Saving..." : report?.parentEmail ? "Update Guardian Email" : "Enable Weekly Parent Digest"}
              </button>
            </>
          )}
        </form>
      </div>
      </>
      )}
    </div>
  );
}

export default function StudentWeeklyReportPage() {
  return (
    <Suspense
      fallback={<div className="flex min-h-[300px] items-center justify-center text-xs text-slate-500">Loading your weekly report...</div>}
    >
      <StudentWeeklyReportContent />
    </Suspense>
  );
}
