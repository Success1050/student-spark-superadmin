"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, GraduationCap, Printer } from "lucide-react";
import { parentPortalApi } from "@/lib/api/finance-parent.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { ReportCardPreviewModal } from "@/components/grading/ReportCardPreviewModal";
import type { StudentReportCardPayload } from "@/lib/utils/report-card-html";
import { StudentFeesWorkspace } from "@/components/finance/StudentFeesWorkspace";
import { campusApi } from "@/lib/api/student-social-campus.api";

export default function ParentWardDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<"REPORT" | "FEES">("REPORT");
  const [previewReportCard, setPreviewReportCard] = useState<StudentReportCardPayload | null>(null);

  // "" = current term (from the ward dossier); otherwise a past published term.
  const [historyTermId, setHistoryTermId] = useState("");

  const { data: currentReport, isLoading, refetch } = useQuery({
    queryKey: ["web", "parent", "ward-report", id],
    queryFn: () => parentPortalApi.childReport(id),
    enabled: Boolean(id),
  });

  // The child's published results history (terms list + the chosen past term).
  const { data: history } = useQuery({
    queryKey: ["web", "parent", "ward-grades", id, historyTermId || "current"],
    queryFn: () => campusApi.myGrades(historyTermId || undefined, id),
    enabled: Boolean(id),
    placeholderData: (prev) => prev,
  });

  if (isLoading) return <DataTableSkeleton rows={6} />;

  const pastTerms: any[] = history?.publishedCards || [];
  const viewingPast = Boolean(historyTermId && history);
  const report: any = viewingPast
    ? {
        ...currentReport,
        ...history,
        student: { ...currentReport?.student, ...history?.student },
        overallAverage: history?.currentReportCard?.overallAverage ?? 0,
        attendancePercent: history?.currentReportCard?.attendancePercent ?? 0,
        schoolClass: history?.currentReportCard?.schoolClass
          ? {
              name: history.currentReportCard.schoolClass.name,
              totalStudents: history?.classTotalStudents || 0,
            }
          : undefined,
        invoices: currentReport?.invoices,
      }
    : currentReport;

  const grades = report?.grades || report?.subjectGrades || [];
  const invoices = report?.invoices || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/parent"
        backLabel="Back to Linked Wards"
        eyebrow="Ward Academic & Fee Dossier"
        title={report?.student?.fullName || "Ward Report Card"}
        subtitle={`${report?.student?.schoolName || ""} · ${report?.student?.className || ""}`}
        actions={
          <button
            type="button"
            onClick={() => {
              const rc = report?.currentReportCard || report || {};
              const sGrades: any[] = grades || [];
              setPreviewReportCard({
                school: report?.school || {
                  name: report?.student?.schoolName || "School",
                  institutionType: report?.student?.institutionType || "SECONDARY",
                },
                schoolClass: report?.schoolClass || {
                  name: report?.student?.className || "Class",
                  totalStudents: report?.classTotalStudents || 0,
                },
                term: report?.term || { name: "Current Term", sessionName: "" },
                gpaScaleMax: report?.gpaScaleMax || 5.0,
                assessmentConfig: report?.assessmentConfig || undefined,
                traitRatings: report?.traitRatings || undefined,
                student: {
                  studentId: id,
                  fullName: report?.student?.fullName || "Ward",
                  matricOrAdmissionNo: report?.student?.matricOrAdmissionNo || null,
                },
                summary: {
                  totalScore: Number(rc.totalScore || report?.totalScore || 0),
                  overallAverage: Number(rc.overallAverage ?? report?.overallAverage ?? 0),
                  overallPosition: rc.overallPosition ?? null,
                  overallOrdinal: rc.overallOrdinal ?? null,
                  gpa: Number(rc.gpa ?? report?.gpa ?? 0),
                  cgpa: Number(rc.cgpa ?? 0),
                  attendancePercent: Number(report?.attendancePercent ?? rc.attendancePercent ?? 0),
                  teacherRemark: rc.teacherRemark ?? null,
                  principalRemark: rc.principalRemark ?? null,
                  published: Boolean(rc.published ?? true),
                },
                subjectGrades: sGrades.map((g: any) => ({
                  subjectId: g.subjectId,
                  name: g.subjectName || g.subject?.name || "Subject",
                  courseCode: g.courseCode || g.subject?.courseCode || "",
                  creditUnits: g.subject?.creditUnits || 1,
                  scoresJson: g.scoresJson,
                  totalScore: g.totalScore ?? null,
                  classAverage: g.classAverage ?? null,
                  letterGrade: g.letterGrade || g.grade || "—",
                  gradePoint: g.gradePoint ?? null,
                  subjectOrdinal: g.subjectOrdinal ?? null,
                  teacherComment: g.teacherComment ?? null,
                  isRecorded: g.totalScore !== null && g.totalScore !== undefined,
                })),
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Print Official Report
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
        <KpiCard title="Attendance" value={`${report?.attendancePercent ?? 0}%`} icon={GraduationCap} accent="emerald" />
        <KpiCard title="Current Average" value={`${report?.overallAverage ?? 0}%`} icon={GraduationCap} accent="indigo" />
        <KpiCard title="Pending Invoices" value={invoices.filter((i: any) => i.status !== "PAID").length} icon={CreditCard} accent="rose" />
      </div>

      {pastTerms.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-slate-500">Results for:</label>
          <select
            value={historyTermId}
            onChange={(e) => setHistoryTermId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-bold"
          >
            <option value="">Current term</option>
            {pastTerms.map((rc: any) => (
              <option key={rc.termId} value={rc.termId}>
                {rc.term?.session?.name ? `${rc.term.session.name} · ` : ""}
                {rc.term?.name}
                {rc.schoolClass?.name ? ` · ${rc.schoolClass.name}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => setTab("REPORT")} className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${tab === "REPORT" ? "bg-indigo-600 text-white" : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"}`}>
          Academic Grades ({grades.length})
        </button>
        <button type="button" onClick={() => setTab("FEES")} className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${tab === "FEES" ? "bg-indigo-600 text-white" : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"}`}>
          School Fees & Paystack ({invoices.length})
        </button>
      </div>

      {tab === "REPORT" ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-3.5">Subject</th>
                <th className="p-3.5">Total</th>
                <th className="p-3.5">Grade</th>
                <th className="p-3.5">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {grades.map((g: any, idx: number) => (
                <tr key={g.subjectId || idx}>
                  <td className="p-3.5 font-bold">{g.subjectName || g.subject?.name}</td>
                  <td className="p-3.5 font-mono font-bold">{g.totalScore}</td>
                  <td className="p-3.5"><StatusBadge status={g.letterGrade || g.grade || "—"} variant="indigo" /></td>
                  <td className="p-3.5 text-slate-500">{g.teacherComment || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <StudentFeesWorkspace
          studentId={id}
          schoolId={report?.school?.id || report?.student?.schoolId}
          schoolName={report?.school?.name || report?.student?.schoolName}
          schoolLogoUrl={report?.school?.logoUrl}
          isParent
          isTertiary={Boolean(report?.school?.isTertiary)}
          onPaymentVerified={async () => {
            await refetch();
          }}
        />
      )}

      <ReportCardPreviewModal
        reportCard={previewReportCard}
        onClose={() => setPreviewReportCard(null)}
      />
    </div>
  );
}
