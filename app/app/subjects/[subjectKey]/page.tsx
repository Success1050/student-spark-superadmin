"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, FileText, GraduationCap, Moon, Newspaper, Timer, Zap } from "lucide-react";
import { examCountdownText, formatMinutes, readinessTone, studyHubApi, webLinks } from "@/lib/api/study-hub.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";

type Tab = "topics" | "notes" | "papers" | "focus" | "plan";

const safeDecode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });

export default function SubjectDetailPage() {
  const params = useParams<{ subjectKey: string }>();
  const subjectKey = safeDecode(String(params?.subjectKey || ""));
  const [tab, setTab] = useState<Tab>("topics");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["web", "study-hub", "subject", subjectKey],
    queryFn: () => studyHubApi.subject(subjectKey),
    enabled: Boolean(subjectKey),
  });

  const s = data?.subject;
  const countdown = s ? examCountdownText(s.daysToExam) : null;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "topics", label: "Topics", count: data?.topics.length },
    { key: "notes", label: "Notes", count: data?.notes.length },
    { key: "papers", label: "Past papers", count: data?.pastQuestions.length },
    { key: "focus", label: "Focus history", count: data?.focusSessions.length },
    { key: "plan", label: "Upcoming plan", count: data?.upcomingTasks.length },
  ];

  const panel = "rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs";
  const empty = (text: string) => <div className={`${panel} text-center text-slate-500`}>{text}</div>;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/app/subjects"
        backLabel="Back to My Subjects"
        eyebrow={s?.examCode ? `${s.examCode} subject` : "My Subjects"}
        title={s?.name || "Subject"}
        subtitle={
          s
            ? [countdown, s.examDate ? `Exam ${fmtDate(s.examDate)}${s.examDateSource === "exam_track" ? " (exam track)" : ""}` : null]
                .filter(Boolean)
                .join(" · ") || "Readiness, topics, notes, past papers and focus history."
            : undefined
        }
        actions={
          s ? (
            <div className="flex flex-wrap gap-2">
              {s.weakest[0] ? (
                <Link
                  href={webLinks.fixIt(s.weakest[0].subjectKey, s.weakest[0].topic)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
                >
                  <Zap className="h-3.5 w-3.5" /> Fix {s.weakest[0].topic}
                </Link>
              ) : null}
              {s.links.examTrack ? (
                <Link
                  href={webLinks.examTrack()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold"
                >
                  <GraduationCap className="h-3.5 w-3.5 text-indigo-500" /> Exam track
                </Link>
              ) : null}
            </div>
          ) : null
        }
      />

      {isLoading && !data ? (
        <div className={`${panel} text-center text-slate-500`}>Loading subject...</div>
      ) : isError && !data ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-6 text-center text-xs">
          <p className="font-bold text-rose-700">{extractWebApiError(error)}</p>
          <button type="button" onClick={() => void refetch()} className="mt-2 font-bold text-indigo-600 cursor-pointer">
            Try again
          </button>
        </div>
      ) : s && data ? (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <KpiCard title="Readiness" value={s.practised ? `${s.readiness}%` : "—"} icon={GraduationCap} accent="emerald" />
            <KpiCard title="Topics practised" value={s.topicsTotal ? `${s.topicsPractised}/${s.topicsTotal}` : s.topicsPractised} icon={FileText} accent="indigo" />
            <KpiCard title="Focus this week" value={formatMinutes(s.focusMinutesThisWeek)} icon={Timer} accent="cyan" />
            <KpiCard
              title={s.goalSource === "saved" ? "Weekly goal" : "Suggested weekly"}
              value={formatMinutes(s.suggestedWeeklyMinutes)}
              icon={CalendarDays}
              accent="amber"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${tab === t.key ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"}`}
              >
                {t.label}
                {t.count ? ` · ${t.count}` : ""}
              </button>
            ))}
          </div>

          {tab === "topics" &&
            (data.topics.length === 0 ? (
              empty("No topics yet. Practise with quizzes, drills or exam-track questions and your topics will show here.")
            ) : (
              <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
                {data.topics.map((t) => {
                  const tt = readinessTone(t.score ?? 0);
                  return (
                    <div key={t.topic} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{t.topic}</p>
                        <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className={`h-full ${tt.bar}`} style={{ width: `${t.score ?? 0}%` }} />
                        </div>
                      </div>
                      <span className={`w-28 text-right font-extrabold ${t.score === null ? "text-slate-400" : tt.text}`}>
                        {t.score === null ? "Not practised" : `${t.score}% · ${t.attempts}`}
                      </span>
                      {t.score !== null && t.score < 70 ? (
                        <Link href={webLinks.fixIt(t.subjectKey, t.topic)} className="rounded-lg bg-indigo-600 px-2.5 py-1.5 font-bold text-white">
                          Fix it
                        </Link>
                      ) : (
                        <span className="w-[52px]" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

          {tab === "notes" &&
            (data.notes.length === 0 ? (
              empty("No notes for this subject yet. Upload notes with this course code to see them here.")
            ) : (
              <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
                {data.notes.map((n) => (
                  <Link key={n.id} href={webLinks.notes()} className="flex items-center gap-3 py-2.5 hover:text-indigo-600">
                    <FileText className="h-4 w-4 text-indigo-500" />
                    <span className="flex-1 font-bold">{n.title}</span>
                    <span className="text-slate-500">
                      {n.courseCode} · {fmtDate(n.createdAt)}
                    </span>
                  </Link>
                ))}
              </div>
            ))}

          {tab === "papers" &&
            (data.pastQuestions.length === 0 ? (
              empty("No past papers for this subject yet.")
            ) : (
              <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
                {data.pastQuestions.map((p) => (
                  <Link key={p.id} href={webLinks.pastPaper(p.id)} className="flex items-center gap-3 py-2.5 hover:text-indigo-600">
                    <Newspaper className="h-4 w-4 text-indigo-500" />
                    <span className="flex-1 font-bold">{p.title}</span>
                    <span className="text-slate-500">
                      {p.subject} · {p.year}
                    </span>
                  </Link>
                ))}
              </div>
            ))}

          {tab === "focus" &&
            (data.focusSessions.length === 0 ? (
              empty("No focus sessions for this subject yet. Start a focus session and pick this subject.")
            ) : (
              <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
                {data.focusSessions.map((f) => (
                  <div key={f.id} className="flex items-center gap-3 py-2.5">
                    {f.deepFocus ? <Moon className="h-4 w-4 text-indigo-500" /> : <Timer className="h-4 w-4 text-indigo-500" />}
                    <span className="flex-1 font-bold">
                      {formatMinutes(f.minutes)}
                      {f.topic ? ` · ${f.topic}` : ""}
                    </span>
                    <span className="text-slate-500">
                      {fmtDate(f.startedAt)}, {fmtTime(f.startedAt)}
                      {f.status === "ABANDONED" ? " · ended early" : ""}
                    </span>
                  </div>
                ))}
              </div>
            ))}

          {tab === "plan" &&
            (data.upcomingTasks.length === 0 ? (
              empty("No upcoming study plan tasks for this subject.")
            ) : (
              <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
                {data.upcomingTasks.map((t) => (
                  <Link key={t.id} href="/app/planner" className="flex items-center gap-3 py-2.5 hover:text-indigo-600">
                    <CalendarDays className="h-4 w-4 text-indigo-500" />
                    <span className="flex-1 font-bold">{t.title}</span>
                    <span className="text-slate-500">
                      {fmtDate(t.startTime)}, {fmtTime(t.startTime)} · {formatMinutes(t.durationMinutes)}
                    </span>
                  </Link>
                ))}
              </div>
            ))}
        </>
      ) : null}
    </div>
  );
}
