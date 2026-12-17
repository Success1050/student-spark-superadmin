"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Loader2, Search, Users } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import {
  MemberCredentialSlipData,
  MemberCredentialSlipModal,
} from "@/components/school-admin/MemberCredentialSlipModal";
import { extractWebApiError } from "@/lib/api/web-client";
import { confirmDialog } from "@/lib/utils/confirm";

export default function TeacherRosterPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [search, setSearch] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [inspectStudentId, setInspectStudentId] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetSlip, setResetSlip] = useState<MemberCredentialSlipData | null>(null);

  const { data: classes = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
  });

  const { data: roster = [], isLoading } = useQuery({
    queryKey: ["web", "teacher", "roster", selectedClassId, search],
    queryFn: () =>
      teacherPortalApi.roster({
        classId: selectedClassId || undefined,
        search: search || undefined,
      }),
  });

  const { data: detail, isLoading: detailLoading, isError: detailError } = useQuery({
    queryKey: ["web", "teacher", "student-detail", inspectStudentId],
    queryFn: () => teacherPortalApi.studentDetail(inspectStudentId!),
    enabled: Boolean(inspectStudentId),
  });

  // Only the student's form / class teacher may reset; the server's 403 message explains otherwise.
  const handleResetStudentPassword = async () => {
    if (!inspectStudentId || resetting) return;
    const name = detail?.student?.fullName || "this student";
    const ok = await confirmDialog({
      title: "Reset password?",
      message: `${name} will get a new temporary password and be signed out of other devices. Their current password will stop working.`,
      confirmLabel: "Reset password",
      variant: "danger",
    });
    if (!ok) return;
    setResetting(true);
    try {
      const res = await teacherPortalApi.resetStudentPassword(inspectStudentId);
      const next = res?.credentialSlip || res || {};
      setResetSlip({
        ...next,
        fullName: next.fullName || detail?.student?.fullName,
        matricOrAdmissionNo: detail?.student?.matricOrAdmissionNo,
        className: next.className || detail?.student?.className,
      });
      toast.success("New temporary password issued.");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow={isTertiary ? "Course Students" : "Class Students"}
        title="Enrolled Student Roster"
        subtitle={
          isTertiary
            ? "Filter students by level/class and inspect semester grades, CGPA, attendance & fee clearance dossiers."
            : "Filter students by class and inspect term averages, positions, attendance & report card dossiers."
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isTertiary
                ? "Search student name or matric number..."
                : "Search student name or admission ID..."
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
        >
          <option value="">
            {isTertiary ? "All Assigned Levels" : "All Assigned Classes"}
          </option>
          {classes.map((c: any) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : roster.length === 0 ? (
        <EmptyState icon={Users} title="No students in roster" description="Students assigned to your classes will appear here." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {roster.map((st: any) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setInspectStudentId(st.id)}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 text-left shadow-xs hover:border-indigo-400 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="md" />
                <div className="min-w-0">
                  <p className="truncate font-bold text-sm">{st.fullName}</p>
                  <p className="font-mono text-[11px] text-slate-400">{st.matricOrAdmissionNo}</p>
                  <p className="text-[11px] text-slate-500">{st.className}</p>
                </div>
              </div>
              {isTertiary ? (
                <StatusBadge status={`CGPA ${Number(st.cgpa ?? 0).toFixed(2)}`} variant="indigo" />
              ) : (
                <StatusBadge status={st.className || "View Record"} variant="indigo" />
              )}
            </button>
          ))}
        </div>
      )}

      <SlideOverDrawer
        open={Boolean(inspectStudentId)}
        onClose={() => setInspectStudentId(null)}
        title={detail?.student?.fullName || "Student Academic Record"}
        subtitle={
          detail
            ? [detail.student?.matricOrAdmissionNo, detail.student?.className]
                .filter(Boolean)
                .join(" · ")
            : detailLoading
              ? "Loading record..."
              : ""
        }
      >
        {detailLoading && (
          <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading student record">
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[68px] rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
            <div className="h-4 w-40 rounded bg-slate-100 dark:bg-slate-800" />
            <div className="space-y-1.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          </div>
        )}
        {detailError && !detailLoading && (
          <p className="text-xs text-rose-600">
            Couldn&apos;t load this student&apos;s record. Close and try again.
          </p>
        )}
        {detail && (
          <div className="space-y-5 text-xs">
            <div className="flex justify-end">
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetStudentPassword}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-100 cursor-pointer disabled:opacity-60"
                title="Form / class teachers can reset their students' passwords"
              >
                {resetting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                Reset password
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[10px] text-slate-400 uppercase font-bold">
                  {isTertiary ? "Semester Avg" : "Term Average"}
                </p>
                <p className="text-lg font-extrabold">{detail.summary?.overallAverage ?? 0}%</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[10px] text-slate-400 uppercase font-bold">
                  {isTertiary ? "GPA" : "Position"}
                </p>
                <p className="text-lg font-extrabold">
                  {isTertiary
                    ? Number(detail.summary?.gpa ?? 0).toFixed(2)
                    : detail.summary?.overallOrdinal || "—"}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-[10px] text-slate-400 uppercase font-bold">Attendance</p>
                <p className="text-lg font-extrabold">{detail.attendance?.overallPercent ?? 0}%</p>
              </div>
            </div>

            <div>
              <h3 className="font-extrabold mb-2">
                {isTertiary ? "Course Scores" : "Subject Scores"} (
                {detail.term?.name || (isTertiary ? "Current Semester" : "Current Term")})
              </h3>
              <div className="space-y-1.5">
                {(detail.subjects || []).map((sub: any) => (
                  <div key={sub.subjectId} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-2.5">
                    <div>
                      <p className="font-bold">{sub.courseCode} · {sub.name}</p>
                    </div>
                    {sub.totalScore !== null && sub.totalScore !== undefined ? (
                      <span className="font-mono font-bold">
                        {sub.totalScore}
                        {sub.letterGrade ? ` (${sub.letterGrade})` : ""}
                      </span>
                    ) : (
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Not scored yet
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      <MemberCredentialSlipModal
        open={Boolean(resetSlip)}
        onClose={() => setResetSlip(null)}
        slip={resetSlip}
        variant="student"
        idLabel={isTertiary ? "Matric No / Login ID" : "Admission No / Login ID"}
      />
    </div>
  );
}
