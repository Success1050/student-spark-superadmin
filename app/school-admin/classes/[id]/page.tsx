"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, FileSpreadsheet, Trophy, Users } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton } from "@/components/ui/DataState";

export default function SchoolAdminClassDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );
  const schoolId = user?.schoolId || "";

  const { data, isLoading } = useQuery({
    queryKey: ["web", "school-admin", "class-details", schoolId, id],
    queryFn: () => schoolAdminPortalApi.classDetails(schoolId, id),
    enabled: Boolean(schoolId && id),
  });

  if (isLoading) return <DataTableSkeleton rows={6} />;

  const cls = data?.schoolClass;
  const students = data?.students || [];
  const teachers = data?.currentTeachers || data?.teachers || [];
  const topStudents = data?.leadingStudents || data?.topStudents || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin/classes"
        backLabel="Back to Classes"
        eyebrow="Class & Cohort Dossier"
        title={cls?.name || "Class Overview"}
        subtitle={`${cls?.department?.name || "General"} · Invite Code ${cls?.inviteCode || "—"}`}
        actions={
          <div className="flex gap-2">
            <Link
              href={`/school-admin/broadsheet?classId=${id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Class Broadsheet
            </Link>
            <Link
              href={`/school-admin/live-rankings`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              Rankings
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="Total Students" value={data?.counts?.totalStudents ?? students.length} icon={Users} accent="indigo" />
        <KpiCard title={isTertiary ? "Assigned Lecturers" : "Assigned Teachers"} value={data?.counts?.currentTeachersCount ?? teachers.length} icon={CheckCircle2} accent="cyan" />
        <KpiCard title={isTertiary ? "Courses" : "Subjects"} value={data?.counts?.subjectsCount ?? 0} icon={BookOpen} accent="emerald" />
        <KpiCard title="Attendance" value={`${data?.counts?.attendancePercent ?? 0}%`} icon={Trophy} accent="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Top Performing Students</h2>
          {topStudents.length === 0 ? (
            <p className="text-slate-400">No graded term standings yet.</p>
          ) : (
            topStudents.slice(0, 5).map((st: any, idx: number) => (
              <Link
                key={st.studentProfileId || st.studentId || st.userId || idx}
                href={`/school-admin/students/${st.studentProfileId || st.studentId || st.id}`}
                className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 hover:border hover:border-indigo-400"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-extrabold text-amber-600">{st.overallOrdinal || `#${idx + 1}`}</span>
                  <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="xs" />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{st.fullName}</p>
                    <p className="text-[10px] text-slate-400">{st.subjectsGraded ?? 0} subjects</p>
                  </div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <p className="font-bold text-emerald-600">{Number(st.overallAverage ?? 0).toFixed(1)}%</p>
                  {isTertiary && st.gpa !== null && st.gpa !== undefined && (
                    <p className="text-[10px] text-indigo-600">GPA {Number(st.gpa).toFixed(2)}</p>
                  )}
                </div>
              </Link>
            ))
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Enrolled Class Roster ({students.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {students.map((st: any) => (
              <Link
                key={st.id}
                href={`/school-admin/students/${st.id}`}
                className="flex items-center gap-2.5 rounded-xl border border-slate-100 dark:border-slate-800 p-2.5 hover:border-indigo-400"
              >
                <UserAvatar avatarUrl={st.avatarUrl || st.user?.avatarUrl} name={st.fullName || st.user?.fullName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-bold">{st.fullName || st.user?.fullName}</p>
                  <p className="font-mono text-[11px] text-slate-400">{st.matricOrAdmissionNo}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
