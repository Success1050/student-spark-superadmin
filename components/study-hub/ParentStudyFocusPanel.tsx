"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, Timer } from "lucide-react";
import { formatMinutes, readinessTone, studyHubApi, weekdayShort } from "@/lib/api/study-hub.api";
import { UserAvatar } from "@/components/ui/Avatars";

/** Parent home: this week's study focus per linked child (personal-plan perk; locked children show why). */
export function ParentStudyFocusPanel() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["web", "parent", "children-focus"],
    queryFn: () => studyHubApi.parentChildrenFocus(),
    staleTime: 60_000,
  });

  if (isError) return null;
  const children = data?.children ?? [];
  if (!isLoading && children.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 text-xs space-y-4">
      <div className="flex items-center gap-2">
        <Timer className="h-4 w-4 text-indigo-500" />
        <p className="text-sm font-extrabold">Study focus this week</p>
      </div>
      {isLoading && !data ? (
        <p className="text-slate-500">Loading study focus...</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {children.map((c) => (
            <div key={c.studentId} className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <UserAvatar avatarUrl={c.avatarUrl} name={c.name} size="sm" />
                <p className="flex-1 truncate font-extrabold">{c.name}</p>
              </div>
              {c.locked ? (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <p>{c.reason}</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <Stat label="Focused" value={formatMinutes(c.focusMinutesTotal)} />
                    <Stat label="Drills" value={String(c.drillsCompleted)} />
                    <Stat label="Quizzes" value={String(c.quizzesCompleted)} />
                    <Stat
                      label="Readiness"
                      value={c.readinessAvg === null ? "—" : `${c.readinessAvg}%`}
                      className={c.readinessAvg === null ? undefined : readinessTone(c.readinessAvg).text}
                    />
                  </div>
                  <DayBars days={c.focusByDay} />
                  {c.subjects.length > 0 ? (
                    <div className="space-y-1">
                      {c.subjects.slice(0, 4).map((s) => (
                        <div key={`${s.examCode || ""}${s.subject}`} className="flex justify-between">
                          <span className="truncate text-slate-600 dark:text-slate-300">
                            {s.examCode ? `${s.examCode} ` : ""}
                            {s.subject}
                          </span>
                          <span className={`font-extrabold ${readinessTone(s.readiness).text}`}>{s.readiness}%</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2">
      <p className={`text-sm font-extrabold ${className || ""}`}>{value}</p>
      <p className="text-[10px] text-slate-400">{label}</p>
    </div>
  );
}

function DayBars({ days }: { days: { date: string; minutes: number }[] }) {
  const max = Math.max(30, ...days.map((d) => d.minutes));
  return (
    <div className="flex items-end justify-between gap-1">
      {days.map((d) => (
        <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
          <div className="flex h-16 w-3 items-end overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="w-full rounded-full bg-indigo-500" style={{ height: `${Math.round((d.minutes / max) * 100)}%` }} />
          </div>
          <span className="text-[10px] font-bold text-slate-400">{weekdayShort(d.date)}</span>
          <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">{d.minutes ? `${d.minutes}m` : "–"}</span>
        </div>
      ))}
    </div>
  );
}
