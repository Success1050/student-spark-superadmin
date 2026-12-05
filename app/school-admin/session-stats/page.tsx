"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, BarChart3, CheckCircle2, Trophy, Users } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { TermSnapshotCards } from "@/components/school-admin/TermSnapshotCards";

export default function SchoolAdminSessionStatsPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );
  const schoolId = user?.schoolId || "";
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState("");

  const { data: stats, isLoading } = useQuery({
    queryKey: ["web", "school-admin", "session-stats", schoolId, selectedSessionId, selectedTermId],
    queryFn: () =>
      schoolAdminPortalApi.sessionAnalytics(schoolId, {
        sessionId: selectedSessionId || undefined,
        termId: selectedTermId || undefined,
      }),
    enabled: Boolean(schoolId),
  });

  if (isLoading) return <DataTableSkeleton rows={6} />;

  const sessions = stats?.sessions || [];
  const activeSession =
    sessions.find((s: any) => s.id === (selectedSessionId || stats?.scope?.session?.id)) ||
    stats?.scope?.session ||
    sessions[0];
  const terms = stats?.terms || activeSession?.terms || [];
  const summary = stats?.overview || stats?.summary || {};
  const mvp = stats?.overallBest;
  const topStudents = stats?.topStudentsLeaderboard || stats?.topStudentsOverall || stats?.topStudents || [];
  const gradeDist = stats?.gradeDistribution || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin/sessions"
        backLabel="Back to Sessions"
        eyebrow="Session & Term Intelligence"
        title="Academic Performance Analytics"
        subtitle="Cross-term pass rates, top scholars by class, MVP performers, and grade distributions."
        actions={
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                setSelectedTermId("");
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            >
              <option value="">Current / Selected Session</option>
              {sessions.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            >
              <option value="">Full Session</option>
              {terms.map((t: any) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        }
      />

      <TermSnapshotCards
        schoolId={schoolId}
        sessionId={selectedSessionId || undefined}
        termId={selectedTermId || undefined}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="School Average" value={`${Number(summary.schoolAverage ?? 0).toFixed(1)}%`} icon={BarChart3} accent="indigo" />
        <KpiCard title="Pass Rate" value={`${Number(summary.schoolPassRate ?? summary.passRate ?? 0).toFixed(1)}%`} icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Evaluated Scholars" value={summary.participatingStudents ?? summary.registeredStudents ?? summary.studentsEvaluated ?? 0} icon={Users} accent="cyan" />
        <KpiCard title="Distinction Count" value={summary.distinctionCount ?? 0} subtitle={`${summary.publishedCardsCount ?? 0} published cards`} icon={Award} accent="amber" />
      </div>

      {mvp && (
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-600/40 bg-gradient-to-r from-amber-50/90 to-indigo-50/70 dark:from-amber-950/30 dark:to-indigo-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-8 w-8 text-amber-500" />
            <UserAvatar avatarUrl={mvp.avatarUrl} name={mvp.fullName} size="md" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                Overall Best Scholar (MVP)
              </p>
              <p className="text-lg font-extrabold">{mvp.fullName}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {mvp.className} · Avg {Number(mvp.averageScore ?? mvp.meanScore ?? mvp.overallAverage ?? 0).toFixed(1)}%
                {isTertiary ? ` · GPA ${Number(mvp.gpa ?? 0).toFixed(2)}` : ""}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Top Scholars Leaderboard</h2>
          {topStudents.length === 0 ? (
            <p className="text-slate-400">No graded report records found for this scope.</p>
          ) : (
            topStudents.slice(0, 8).map((st: any, idx: number) => (
              <div key={st.studentId || idx} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-extrabold text-indigo-600">#{idx + 1}</span>
                  <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="sm" />
                  <div>
                    <p className="font-bold">{st.fullName}</p>
                    <p className="text-[11px] text-slate-400">{st.className}</p>
                  </div>
                </div>
                <span className="font-mono font-bold text-emerald-600">
                  {Number(st.averageScore ?? st.meanScore ?? st.overallAverage ?? 0).toFixed(1)}%
                </span>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Grade Distribution</h2>
          {gradeDist.length === 0 ? (
            <p className="text-slate-400">No grade distribution available.</p>
          ) : (
            gradeDist.map((g: any) => (
              <div key={g.grade} className="space-y-1">
                <div className="flex justify-between font-bold">
                  <span>Grade {g.grade}</span>
                  <span>{g.count} ({g.percent ?? 0}%)</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${Math.min(100, Number(g.percent ?? 0))}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
