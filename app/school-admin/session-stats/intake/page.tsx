"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, Lock, Trophy, UserPlus, Users } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton, EmptyState, ErrorState } from "@/components/ui/DataState";
import { formatDate } from "@/lib/utils/format";

const selectClass =
  "rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold";

export default function SchoolAdminTermIntakePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const sessionId = searchParams.get("sessionId") || "";
  const termId = searchParams.get("termId") || "";
  const [classFilter, setClassFilter] = useState<string>("ALL");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["web", "school-admin", "term-snapshot", schoolId, sessionId, termId, "details"],
    queryFn: () =>
      schoolAdminPortalApi.termSnapshot(schoolId, {
        sessionId: sessionId || undefined,
        termId: termId || undefined,
        details: true,
      }),
    enabled: Boolean(schoolId),
  });

  const setScope = (next: { sessionId?: string; termId?: string }) => {
    const q = new URLSearchParams();
    if (next.sessionId) q.set("sessionId", next.sessionId);
    if (next.termId) q.set("termId", next.termId);
    setClassFilter("ALL");
    router.replace(`/school-admin/session-stats/intake${q.toString() ? `?${q.toString()}` : ""}`);
  };

  const intake = data?.intake;
  const students = useMemo(() => {
    const list = intake?.students || [];
    if (classFilter === "ALL") return list;
    return list.filter((s) => (s.classId || "NONE") === classFilter);
  }, [intake?.students, classFilter]);

  if (isLoading) return <DataTableSkeleton rows={6} />;
  if (isError || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  const activeSession = data.sessions.find((s) => s.id === data.scope.session.id);
  const periodLabel = data.scope.term ? "this term" : "this session";
  const scopeName = data.scope.term
    ? `${data.scope.term.name}, ${data.scope.session.name}`
    : `${data.scope.session.name} (full session)`;

  return (
    <div className="space-y-6 text-xs">
      <PortalPageHeader
        backHref="/school-admin/session-stats"
        backLabel="Back to Stats"
        eyebrow="New intake"
        title="Who joined"
        subtitle={`${scopeName} · ${formatDate(data.scope.periodStart)} to ${formatDate(data.scope.periodEnd)}`}
        actions={
          <div className="flex flex-wrap gap-2 text-xs">
            <select
              value={data.scope.session.id}
              onChange={(e) => setScope({ sessionId: e.target.value })}
              className={selectClass}
            >
              {data.sessions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={data.scope.term?.id || ""}
              onChange={(e) => setScope({ sessionId: data.scope.session.id, termId: e.target.value || undefined })}
              className={selectClass}
            >
              <option value="">Full Session</option>
              {(activeSession?.terms || []).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        }
      />

      {data.hidden.intake || !intake ? (
        <EmptyState icon={Lock} title="No access" description="Ask the main admin for access." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard title="New students" value={intake.newStudents} icon={GraduationCap} accent="indigo" />
            <KpiCard title="New teachers" value={intake.newTeachers} icon={Users} accent="cyan" />
            <KpiCard
              title="Total"
              value={intake.total}
              subtitle={intake.topClass ? `Most in ${intake.topClass.className} (${intake.topClass.count})` : undefined}
              icon={UserPlus}
              accent="emerald"
            />
          </div>

          {intake.total === 0 ? (
            <EmptyState icon={UserPlus} title="Nobody new" description={`No new students or teachers ${periodLabel}.`} />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800/80 dark:bg-slate-900 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold">New students ({students.length})</h2>
                  {intake.students && (
                    <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className={selectClass}>
                      <option value="ALL">All classes</option>
                      {intake.byClass.map((c) => (
                        <option key={c.classId || "NONE"} value={c.classId || "NONE"}>
                          {c.className} ({c.count})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {!intake.students ? (
                  <p className="flex items-center gap-2 text-slate-500">
                    <Lock className="h-4 w-4" /> Ask the main admin for access to students.
                  </p>
                ) : students.length === 0 ? (
                  <p className="text-slate-400">No new students {periodLabel}.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="text-[11px] uppercase text-slate-400">
                        <tr>
                          <th className="py-2 pr-3">Name</th>
                          <th className="py-2 pr-3">Login ID</th>
                          <th className="py-2 pr-3">Class</th>
                          <th className="py-2">Joined</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {students.map((s) => (
                          <tr key={s.userId}>
                            <td className="py-2 pr-3">
                              {s.studentProfileId ? (
                                <Link href={`/school-admin/students/${s.studentProfileId}`} className="flex items-center gap-2 font-bold hover:text-indigo-600">
                                  <UserAvatar avatarUrl={s.avatarUrl} name={s.fullName} size="sm" />
                                  {s.fullName}
                                </Link>
                              ) : (
                                <span className="flex items-center gap-2 font-bold">
                                  <UserAvatar avatarUrl={s.avatarUrl} name={s.fullName} size="sm" />
                                  {s.fullName}
                                </span>
                              )}
                            </td>
                            <td className="py-2 pr-3 font-mono">{s.loginId || s.matricOrAdmissionNo || "—"}</td>
                            <td className="py-2 pr-3">{s.className || "No class yet"}</td>
                            <td className="py-2">{formatDate(s.joinedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800/80 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold">By class</h2>
                  {intake.byClass.length === 0 ? (
                    <p className="text-slate-400">No new students {periodLabel}.</p>
                  ) : (
                    intake.byClass.map((c) => (
                      <button
                        key={c.classId || "NONE"}
                        type="button"
                        onClick={() => setClassFilter(c.classId || "NONE")}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left ${
                          c.isTop
                            ? "border border-amber-300/70 bg-amber-50 dark:border-amber-600/40 dark:bg-amber-950/30"
                            : "border border-slate-100 dark:border-slate-800"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 font-bold">
                          {c.isTop && <Trophy className="h-3.5 w-3.5 text-amber-500" />}
                          {c.className}
                        </span>
                        <span className="font-mono font-bold">{c.count}</span>
                      </button>
                    ))
                  )}
                </div>

                <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800/80 dark:bg-slate-900">
                  <h2 className="text-sm font-extrabold">New teachers ({intake.newTeachers})</h2>
                  {!intake.teachers ? (
                    <p className="flex items-center gap-2 text-slate-500">
                      <Lock className="h-4 w-4" /> Ask the main admin for access to staff.
                    </p>
                  ) : intake.teachers.length === 0 ? (
                    <p className="text-slate-400">No new teachers {periodLabel}.</p>
                  ) : (
                    intake.teachers.map((t) => {
                      const body = (
                        <>
                          <UserAvatar avatarUrl={t.avatarUrl} name={t.fullName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-bold">{t.fullName}</p>
                            <p className="text-slate-400">
                              {t.loginId || t.staffId || "—"} · Joined {formatDate(t.joinedAt)}
                            </p>
                          </div>
                        </>
                      );
                      return t.teacherProfileId ? (
                        <Link
                          key={t.userId}
                          href={`/school-admin/teachers/${t.teacherProfileId}`}
                          className="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5 hover:border-indigo-300 dark:border-slate-800"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div key={t.userId} className="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                          {body}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
