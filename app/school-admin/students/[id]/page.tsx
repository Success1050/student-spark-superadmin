"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { ImageEditControls } from "@/components/ui/ImagePickerField";
import { ReportCardPreviewModal } from "@/components/grading/ReportCardPreviewModal";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";
import {
  StudentCredentialSlipData,
  StudentCredentialSlipModal,
} from "@/components/school-admin/StudentCredentialSlipModal";
import { EnrollStudentModal } from "@/components/school-admin/EnrollStudentModal";
import { STATIC_STALE_MS } from "@/lib/constants/query";
import { displayEmail } from "@/lib/utils/display-email";
import { formatParentCode, PARENT_CODE_HELP } from "@/lib/utils/login-slips";
import { confirmDialog } from "@/lib/utils/confirm";

type DossierTab = "OVERVIEW" | "SUBJECTS" | "ATTENDANCE" | "TRAITS" | "FEES";

function formatDateShort(iso?: string | null): string {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatNum(val?: number | null, decimals = 1): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  const n = Number(val);
  return Number.isInteger(n) ? String(n) : n.toFixed(decimals);
}

function formatNaira(kobo?: number | null): string {
  return `₦${(Number(kobo || 0) / 100).toLocaleString()}`;
}

function gradeBadgeClasses(grade?: string | null): string {
  const g = (grade || "").trim().toUpperCase();
  if (g.startsWith("A")) return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
  if (g.startsWith("B")) return "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300";
  if (g.startsWith("C")) return "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300";
  if (g.startsWith("D") || g.startsWith("E")) return "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300";
  if (g.startsWith("F")) return "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
  return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
}

function attendanceStatusPill(status: string): { label: string; cls: string } {
  const s = (status || "").toUpperCase();
  if (s === "PRESENT") return { label: "Present", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" };
  if (s === "LATE") return { label: "Late", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
  if (s === "EXCUSED") return { label: "Excused", cls: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300" };
  return { label: "Absent", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" };
}

export default function SchoolAdminStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const [activeTab, setActiveTab] = useState<DossierTab>("OVERVIEW");
  const [selectedTermId, setSelectedTermId] = useState<string | undefined>(undefined);
  const [reportCard, setReportCard] = useState<any>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [slip, setSlip] = useState<StudentCredentialSlipData | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [regeneratedCode, setRegeneratedCode] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  const { data: dashboard } = useQuery({
    queryKey: ["web", "school-admin", "dashboard", schoolId],
    queryFn: () => schoolAdminPortalApi.dashboard(schoolId),
    enabled: Boolean(schoolId),
  });

  const { data: hierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: termRes } = useQuery({
    queryKey: ["web", "school-admin", "terminology", schoolId],
    queryFn: () => schoolAdminPortalApi.terminology(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: studentsRes, refetch: refetchStudents } = useQuery({
    queryKey: ["web", "school-admin", "students-all", schoolId],
    queryFn: () => schoolAdminPortalApi.students(schoolId, { limit: 200 }),
    enabled: Boolean(schoolId),
  });

  const {
    data: record,
    isLoading,
    isFetching,
    error,
    refetch: refetchRecord,
  } = useQuery({
    queryKey: ["web", "school-admin", "student-record", id, selectedTermId],
    queryFn: () => teacherPortalApi.studentDetail(id, selectedTermId),
    enabled: Boolean(id),
  });

  const directoryStudent = (studentsRes?.students || []).find((s: any) => s.id === id);

  const componentLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    (record?.assessmentConfig?.components || []).forEach((c: any) => {
      if (c?.key || c?.id) {
        map.set(c.key || c.id, c.label || c.name || c.key || c.id);
      }
    });
    return map;
  }, [record]);

  const traitLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    (record?.traits?.config?.scaleLabels || []).forEach((s: any) => {
      map.set(String(s.key), s.label);
    });
    return map;
  }, [record]);

  const classes = hierarchy?.allClasses || [];
  const depts = [
    ...(hierarchy?.academicUnits || []).flatMap((u: any) => u.departments || []),
    ...(hierarchy?.unassignedDepartments || []),
  ];
  const terminology = termRes?.terminology ||
    dashboard?.terminology || {
      departmentLabel: "Department",
      levelLabel: "Class / Level",
      studentIdLabel: "Admission / ID No",
    };

  const studentUserId = record?.student?.userId || directoryStudent?.user?.id;
  const studentName = record?.student?.fullName || directoryStudent?.user?.fullName || "Student";
  const studentMatric =
    record?.student?.matricOrAdmissionNo || directoryStudent?.matricOrAdmissionNo || "—";
  const studentClassName =
    record?.student?.className || directoryStudent?.schoolClass?.name || directoryStudent?.level || "Unassigned";
  const studentDeptName =
    record?.student?.departmentName || directoryStudent?.department?.name || "General";
  const avatarUrl = record?.student?.avatarUrl || directoryStudent?.user?.avatarUrl || null;
  const schoolCode = dashboard?.school?.schoolCode || user?.schoolCode || undefined;
  const isTertiary = Boolean(record?.school?.isTertiary);
  const termsList: any[] = record?.terms || [];
  const viewedTerm: { name?: string; session?: string; sessionName?: string; isClosed?: boolean } | null =
    termsList.find((t: { id: string }) => t.id === (selectedTermId || record?.term?.id)) || record?.term || null;

  const handleOpenReportCard = async () => {
    const clsId =
      record?.student?.termClassId ||
      record?.student?.classId ||
      directoryStudent?.schoolClass?.id;
    if (!clsId || !studentUserId) {
      toast.error("Student must be assigned to a class to view the official report card.");
      return;
    }
    setLoadingPdf(true);
    try {
      const payload = await schoolAdminPortalApi.studentReportCard(
        clsId,
        studentUserId,
        record?.term?.id || selectedTermId,
      );
      setReportCard(payload);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setLoadingPdf(false);
    }
  };

  const parentLinkCode: string | null =
    regeneratedCode || record?.student?.parentLinkCode || directoryStudent?.parentLinkCode || null;

  const handleRegenerateParentCode = async () => {
    if (!schoolId || !id || regenerating) return;
    const ok = await confirmDialog({
      title: "Regenerate parent code?",
      message:
        "The old code stops working for new sign-ups. Parents already linked stay linked. Give the new code to the parent.",
      confirmLabel: "Regenerate",
    });
    if (!ok) return;
    setRegenerating(true);
    try {
      const res = await schoolAdminPortalApi.regenerateParentCode(schoolId, id);
      setRegeneratedCode(res?.parentLinkCode || null);
      toast.success("New parent code generated.");
      void refetchStudents();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRegenerating(false);
    }
  };

  const handleResetPasswordFromSlip = async (uid: string) => {
    try {
      const res = await schoolAdminPortalApi.resetMemberPassword(schoolId, uid);
      const nextSlip = res.credentialSlip || res;
      setSlip((prev) => ({
        ...(prev || {}),
        ...nextSlip,
        schoolCode: nextSlip.schoolCode || prev?.schoolCode || schoolCode,
        email: nextSlip.email || prev?.email,
        parentLinkCode: nextSlip.parentLinkCode ?? prev?.parentLinkCode,
        avatarUrl: prev?.avatarUrl,
        userId: uid,
      }));
      toast.success("New temporary password issued!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  if (isLoading && !record) {
    return <DataTableSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin/students"
        backLabel="Back to Students Directory"
        eyebrow="Full Academic, Conduct & Finance Dossier"
        title={studentName}
        subtitle={`${studentMatric} · ${studentClassName} · ${studentDeptName}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {studentUserId && (
              <button
                type="button"
                onClick={() =>
                  setSlip({
                    userId: studentUserId,
                    fullName: studentName,
                    schoolCode,
                    loginId: directoryStudent?.user?.loginId || studentMatric,
                    matricOrAdmissionNo: studentMatric,
                    email: record?.student?.email || directoryStudent?.user?.email,
                    level: studentClassName,
                    parentLinkCode,
                    schoolName: record?.school?.name || dashboard?.school?.name,
                    initialPassword: "",
                    avatarUrl,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                View Credentials
              </button>
            )}
            {directoryStudent && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 px-3.5 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Profile
              </button>
            )}
            <button
              type="button"
              disabled={loadingPdf}
              onClick={handleOpenReportCard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {loadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              Report Card PDF
            </button>
          </div>
        }
      />

      {/* Profile Header Banner + Photo Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex items-center gap-4 min-w-0">
          <UserAvatar avatarUrl={avatarUrl} name={studentName} size="lg" />
          <div className="min-w-0 space-y-1 text-xs">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
              {studentName}
            </h2>
            <p className="font-mono text-slate-500 truncate">
              {studentMatric} · {studentClassName}
            </p>
            <div className="flex items-center gap-2 text-slate-500">
              {record?.school?.logoUrl && (
                <img
                  src={record.school.logoUrl}
                  alt={record.school.name}
                  className="h-4 w-4 rounded object-cover"
                />
              )}
              <span className="truncate">
                {studentDeptName}
                {record?.school?.name ? ` · ${record.school.name}` : ""}
              </span>
            </div>
          </div>
        </div>

        {studentUserId && schoolId && (
          <ImageEditControls
            hasImage={Boolean(avatarUrl)}
            changeLabel="Change Photo"
            uploadLabel="Upload Photo"
            onUpload={async (file) => {
              await schoolAdminPortalApi.uploadMemberAvatar(schoolId, studentUserId, file);
              toast.success("Student photo updated!");
              await Promise.all([refetchRecord(), refetchStudents()]);
            }}
            onRemove={async () => {
              await schoolAdminPortalApi.removeMemberAvatar(schoolId, studentUserId);
              toast.success("Student photo removed.");
              await Promise.all([refetchRecord(), refetchStudents()]);
            }}
          />
        )}
      </div>

      {/* Parent code: parents join with their phone number + this code */}
      {studentUserId && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Parent code
            </p>
            <p className="mt-0.5 font-mono text-lg font-extrabold tracking-widest text-slate-900 dark:text-white">
              {formatParentCode(parentLinkCode) || "Not generated yet"}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-800 dark:text-emerald-200">{PARENT_CODE_HELP}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            {parentLinkCode && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(formatParentCode(parentLinkCode));
                  toast.success("Parent code copied");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            )}
            <button
              type="button"
              disabled={regenerating}
              onClick={handleRegenerateParentCode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-60"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {parentLinkCode ? "Regenerate" : "Generate"}
            </button>
          </div>
        </div>
      )}

      {/* Term Selector Pills */}
      {termsList.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {termsList.map((t: any, idx: number) => {
            const isSelected = (selectedTermId || record?.term?.id) === t.id;
            return (
              <button
                key={t.id || `term-${idx}`}
                type="button"
                onClick={() => setSelectedTermId(t.id)}
                className={`rounded-full px-3.5 py-1.5 font-bold transition cursor-pointer ${
                  isSelected
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                }`}
              >
                {t.name}
                {t.session ? ` (${t.session})` : ""}
                {t.isClosed ? " • Closed" : t.isCurrent ? " • Live" : ""}
              </button>
            );
          })}
          {isFetching && (
            <span className="inline-flex items-center gap-1.5 text-indigo-600 font-semibold ml-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing term...
            </span>
          )}
        </div>
      )}
      {viewedTerm?.isClosed && (
        <ClosedTermBanner termName={viewedTerm.name} sessionName={viewedTerm.session || viewedTerm.sessionName} isAdmin />
      )}

      {/* 5 Sectioned Tabs (1:1 with mobile StudentRecordModal) */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
        {(
          [
            { key: "OVERVIEW", label: "Overview", icon: UserCheck },
            { key: "SUBJECTS", label: "Subjects", icon: BookOpen },
            { key: "ATTENDANCE", label: "Attendance", icon: Calendar },
            { key: "TRAITS", label: "Traits", icon: ClipboardCheck },
            { key: "FEES", label: "Fees & Receipts", icon: Wallet },
          ] as Array<{ key: DossierTab; label: string; icon: any }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && !record ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-xs text-rose-700 space-y-2">
          <p className="font-bold">Could not load detailed academic record.</p>
          <p>{extractWebApiError(error)}</p>
        </div>
      ) : record ? (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === "OVERVIEW" && (
            <div className="space-y-5 text-xs">
              {/* 4 KPI Cards (Institution-aware) */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {isTertiary ? (
                  <>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Term GPA</p>
                      <p className="mt-1 text-2xl font-extrabold text-indigo-600">
                        {Number(record.summary?.gpa || 0).toFixed(2)}
                        <span className="text-xs font-semibold text-slate-400">
                          /{Number(record.school?.gpaScaleMax || 5).toFixed(1)}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Cumulative CGPA</p>
                      <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                        {Number(record.summary?.cgpa || 0).toFixed(2)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Credits (Term/Cum)</p>
                      <p className="mt-1 text-2xl font-extrabold">
                        {record.summary?.termUnits ?? 0}/{record.summary?.cumulativeUnits ?? 0}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Attendance</p>
                      <p
                        className={`mt-1 text-2xl font-extrabold ${
                          record.attendance?.examEligible ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {record.attendance?.overallPercent ?? 0}%
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Overall Avg</p>
                      <p className="mt-1 text-2xl font-extrabold text-indigo-600">
                        {formatNum(record.summary?.overallAverage)}%
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Class Position</p>
                      <p className="mt-1 text-2xl font-extrabold text-amber-600">
                        {record.summary?.overallOrdinal || "—"}
                        {record.summary?.totalInClass ? (
                          <span className="text-xs font-semibold text-slate-400">
                            {" "}
                            / {record.summary.totalInClass}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Subjects Graded</p>
                      <p className="mt-1 text-2xl font-extrabold">
                        {record.summary?.gradedCount ?? 0}/{record.summary?.totalSubjectsCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                      <p className="text-[10px] font-extrabold uppercase text-slate-400">Attendance</p>
                      <p
                        className={`mt-1 text-2xl font-extrabold ${
                          record.attendance?.examEligible ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {record.attendance?.overallPercent ?? 0}%
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Enrollment & Identity */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5">
                  <h3 className="text-sm font-extrabold">Enrollment & Identity</h3>
                  {[
                    [isTertiary ? "Matriculation No" : "Admission / ID No", record.student.matricOrAdmissionNo],
                    ["Class / Cohort", `${record.student.className}${record.student.levelCode ? ` (${record.student.levelCode})` : ""}`],
                    ["Department", record.student.departmentName || "General"],
                    ...(record.student.unitName ? [[isTertiary ? "Faculty / College" : "School Section", record.student.unitName]] : []),
                    ["Email", displayEmail(record.student.email)],
                    ...(record.student.age != null ? [["Age", `${record.student.age} years`]] : []),
                    ["Enrolled Date", formatDateShort(record.student.enrolledAt)],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 py-1.5 last:border-b-0">
                      <span className="text-slate-500">{k}</span>
                      <span className="font-bold text-right">{v}</span>
                    </div>
                  ))}
                </div>

                {/* Parent / Guardian Contact */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5">
                  <h3 className="text-sm font-extrabold">Parent / Guardian Contact</h3>
                  {record.student.guardianName ||
                  record.student.guardianPhone ||
                  record.student.guardianEmail ? (
                    [
                      ["Guardian Name", record.student.guardianName || "Not specified"],
                      ...(record.student.guardianRelationship ? [["Relationship", record.student.guardianRelationship]] : []),
                      ["Phone Number", record.student.guardianPhone || "Not provided"],
                      ["Email Address", record.student.guardianEmail || "Not provided"],
                    ].map(([k, v]) => (
                      <div key={String(k)} className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 py-1.5 last:border-b-0">
                        <span className="text-slate-500">{k}</span>
                        <span className="font-bold text-right">{v}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-500 py-2">No parent or guardian contact saved yet.</p>
                  )}
                </div>

                {/* Term Performance Summary */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5">
                  <h3 className="text-sm font-extrabold">Term Performance Summary</h3>
                  {[
                    ["Active Period", record.term ? `${record.term.name}${record.term.session ? ` • ${record.term.session}` : ""}` : "No Term Created Yet"],
                    ["Total Earned / Obtainable", record.summary.gradedCount > 0 ? `${formatNum(record.summary.totalScore)} / ${record.summary.gradedCount * 100}` : "Not graded yet"],
                    ["Class Average", record.summary.classAverage != null ? `${formatNum(record.summary.classAverage)}%` : "—"],
                    ...(isTertiary && record.summary.standing ? [["Academic Standing", record.summary.standing]] : []),
                    ["Conduct Traits Ticked", `${record.traits?.ratedCount ?? 0} / ${record.traits?.totalTraitsCount ?? 0}`],
                    ["Report Card Status", record.summary.published ? "Published" : "Draft / In Progress"],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 py-1.5 last:border-b-0">
                      <span className="text-slate-500">{k}</span>
                      <span
                        className={`font-bold text-right ${
                          k === "Report Card Status"
                            ? record.summary.published
                              ? "text-emerald-600"
                              : "text-amber-600"
                            : ""
                        }`}
                      >
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SUBJECTS */}
          {activeTab === "SUBJECTS" && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 font-bold">
                <span>
                  {record.subjects.length} Assigned {isTertiary ? "Course(s)" : "Subject(s)"} • {record.summary.gradedCount} Graded
                </span>
                {isTertiary && record.summary.cumulativeUnits > 0 && (
                  <span className="text-indigo-600">{record.summary.termUnits} Term Units</span>
                )}
              </div>

              {record.subjects.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-slate-500">
                  No subjects or courses are attached to {record.student.className} yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {record.subjects.map((subj: any, idx: number) => {
                    const scoreEntries = subj.scoresJson
                      ? Object.entries(subj.scoresJson).filter(([, val]) => val !== null && val !== undefined)
                      : [];
                    return (
                      <div
                        key={subj.subjectId || `${subj.courseCode}-${idx}`}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <h3 className="text-sm font-extrabold">{subj.name}</h3>
                            <p className="text-[11px] font-mono text-slate-500">
                              {subj.courseCode}
                              {subj.creditUnits != null && subj.creditUnits > 0
                                ? ` • ${subj.creditUnits} Unit${subj.creditUnits === 1 ? "" : "s"}`
                                : ""}
                            </p>
                            {subj.teacherName && (
                              <div className="flex items-center gap-2 pt-0.5 text-slate-500">
                                <UserAvatar avatarUrl={subj.teacherAvatarUrl} name={subj.teacherName} size="xs" />
                                <span className="truncate">{subj.teacherName}</span>
                              </div>
                            )}
                          </div>
                          {subj.graded ? (
                            <span className={`shrink-0 rounded-xl px-3 py-1 font-extrabold ${gradeBadgeClasses(subj.letterGrade)}`}>
                              {subj.letterGrade} ({formatNum(subj.totalScore)})
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1 font-bold text-slate-500">
                              Pending
                            </span>
                          )}
                        </div>

                        {scoreEntries.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {scoreEntries.map(([k, v]: [string, any]) => (
                              <span
                                key={k}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                {componentLabelMap.get(k) || k}:{" "}
                                <strong className="text-slate-900 dark:text-white">{v}</strong>
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                          <span>Class Avg: {subj.classAverage != null ? `${formatNum(subj.classAverage)}%` : "—"}</span>
                          <span>Pos: {subj.subjectOrdinal || "—"}</span>
                          <span>Attend: {subj.attendancePercent != null ? `${subj.attendancePercent}%` : "—"}</span>
                        </div>

                        {subj.teacherComment && (
                          <p className="italic text-slate-500">&ldquo;{subj.teacherComment}&rdquo;</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ATTENDANCE */}
          {activeTab === "ATTENDANCE" && (
            <div className="space-y-5 text-xs">
              <div
                className={`flex items-center justify-between gap-4 rounded-2xl border p-5 ${
                  record.attendance.examEligible
                    ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/30"
                }`}
              >
                <div>
                  <h3
                    className={`text-base font-extrabold ${
                      record.attendance.examEligible ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {record.attendance.overallPercent}% Overall Attendance
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    Minimum threshold: {record.attendance.thresholdPercent}% •{" "}
                    {record.attendance.examEligible ? "Eligible for Terminal Exam" : "Below Minimum Exam Threshold"}
                  </p>
                </div>
                {record.attendance.examEligible ? (
                  <ShieldCheck className="h-8 w-8 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="h-8 w-8 text-rose-600 shrink-0" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Present", record.attendance.counts.present, "text-emerald-600"],
                  ["Late", record.attendance.counts.late, "text-amber-600"],
                  ["Excused", record.attendance.counts.excused, "text-blue-600"],
                  ["Absent", record.attendance.counts.absent, "text-rose-600"],
                ].map(([label, val, cls]) => (
                  <div key={String(label)} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                    <p className="text-[10px] font-extrabold uppercase text-slate-400">{label}</p>
                    <p className={`mt-1 text-2xl font-extrabold ${cls}`}>{val as number}</p>
                  </div>
                ))}
              </div>

              {(record.attendance.daysPresent != null || record.attendance.daysSchoolOpened != null) && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2">
                  <h3 className="text-sm font-extrabold">Terminal Attendance Summary</h3>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Days Present (Report Card)</span>
                    <strong>{record.attendance.daysPresent ?? "Not recorded"}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Days School Opened</span>
                    <strong>{record.attendance.daysSchoolOpened ?? "Not configured"}</strong>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-extrabold">
                  Recent Roll Call Logs ({record.attendance.counts.totalSessions} Total)
                </h3>
                {record.attendance.recentLogs.length === 0 ? (
                  <p className="text-slate-500 py-2">No attendance roll-call sessions recorded in this period.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {record.attendance.recentLogs.map((log: any, idx: number) => {
                      const st = attendanceStatusPill(log.status);
                      return (
                        <div key={log.sessionId || `${log.date}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-bold">
                              {log.subjectName} ({log.courseCode})
                            </p>
                            <p className="text-[11px] text-slate-500">{formatDateShort(log.date)}</p>
                          </div>
                          <span className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TRAITS & REMARKS */}
          {activeTab === "TRAITS" && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {(record.traits?.config?.categories || []).map((cat: any, cIdx: number) => (
                  <div
                    key={cat.id || cat.key || `${cat.title}-${cIdx}`}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5"
                  >
                    <h3 className="text-sm font-extrabold">{cat.title}</h3>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(cat.items || []).map((item: any, iIdx: number) => {
                        const val = record.traits.ratings?.[item.key];
                        const desc = val ? traitLabelMap.get(String(val)) : null;
                        return (
                          <div key={item.key || `${cIdx}-${iIdx}`} className="py-2 flex items-center justify-between gap-3">
                            <span>{item.label}</span>
                            {val ? (
                              <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 font-bold text-indigo-600 dark:text-indigo-300">
                                {val}{desc ? ` • ${desc}` : ""}
                              </span>
                            ) : (
                              <span className="text-slate-400">Not ticked</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-extrabold">Terminal Comments & Remarks</h3>
                <div>
                  <p className="text-[11px] font-extrabold uppercase text-slate-400">
                    {isTertiary ? "Academic Adviser / Lecturer Remark" : "Class Teacher's Remark"}
                  </p>
                  <p className="mt-1 rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-slate-700 dark:text-slate-200">
                    {record.summary.teacherRemark || "No class teacher remark saved for this term yet."}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-extrabold uppercase text-slate-400">
                    {isTertiary ? "Head of Department / Dean Remark" : "Head Teacher / Principal's Remark"}
                  </p>
                  <p className="mt-1 rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-slate-700 dark:text-slate-200">
                    {record.summary.principalRemark || "No head teacher / principal remark saved yet."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: FEES & RECEIPTS */}
          {activeTab === "FEES" && (
            <div className="space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 font-bold">
                <span>
                  {record.term?.name || "Current Term"} • {record.student.className}
                </span>
                <span
                  className={
                    record.finance?.termSummary?.isCleared
                      ? "text-emerald-600"
                      : (record.finance?.termSummary?.totalInvoicedKobo || 0) === 0
                        ? "text-slate-500"
                        : "text-amber-600"
                  }
                >
                  {record.finance?.termSummary?.isCleared
                    ? "CLEARED"
                    : (record.finance?.termSummary?.totalInvoicedKobo || 0) === 0
                      ? "NO INVOICE"
                      : "FEES DUE"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Term Invoiced</p>
                  <p className="mt-1 text-xl font-extrabold">{formatNaira(record.finance?.termSummary?.totalInvoicedKobo)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Total Paid</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600">{formatNaira(record.finance?.termSummary?.totalPaidKobo)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Balance</p>
                  <p
                    className={`mt-1 text-xl font-extrabold ${
                      (record.finance?.termSummary?.balanceKobo || 0) > 0 ? "text-rose-600" : "text-emerald-600"
                    }`}
                  >
                    {formatNaira(record.finance?.termSummary?.balanceKobo)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Receipts</p>
                  <p className="mt-1 text-xl font-extrabold text-indigo-600">{record.finance?.termSummary?.receiptsCount ?? 0}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {/* Invoices */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-extrabold">
                    Class & Term Fee Invoices ({record.finance?.termInvoices?.length || 0})
                  </h3>
                  {!record.finance?.termInvoices?.length ? (
                    <p className="text-slate-500">
                      No invoices recorded for {record.student.className} in {record.term?.name || "this term"}.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {record.finance.termInvoices.map((inv: any) => {
                        const isPaid = inv.status === "PAID" || inv.balanceAmountKobo <= 0;
                        const isHalf = !isPaid && inv.paidAmountKobo > 0;
                        return (
                          <div key={inv.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-bold">{inv.feeTitle}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  #{inv.invoiceNumber} • {inv.className || record.student.className}
                                </p>
                              </div>
                              <span
                                className={`rounded-lg px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                                  isPaid
                                    ? "bg-emerald-100 text-emerald-700"
                                    : isHalf
                                      ? "bg-amber-100 text-amber-700"
                                      : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {isPaid ? "PAID" : isHalf ? "HALF PAID" : "UNPAID"}
                              </span>
                            </div>
                            <div className="flex justify-between text-[11px] font-semibold">
                              <span>Billed: {formatNaira(inv.totalAmountKobo)}</span>
                              <span className="text-emerald-600">Paid: {formatNaira(inv.paidAmountKobo)}</span>
                              <span className={inv.balanceAmountKobo > 0 ? "text-rose-600" : "text-emerald-600"}>
                                Bal: {formatNaira(inv.balanceAmountKobo)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Receipts */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-extrabold">
                    Transaction Receipts — {record.term?.name || "Selected Term"} (
                    {record.finance?.termReceipts?.length || 0})
                  </h3>
                  {!record.finance?.termReceipts?.length ? (
                    <p className="text-slate-500">No verified payment receipts for this term yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {record.finance.termReceipts.map((rcp: any) => (
                        <div key={rcp.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-mono font-bold">{rcp.receiptNumber}</p>
                            <p className="text-[11px] text-slate-500">
                              {rcp.feeTitle} • {rcp.className || record.student.className}
                            </p>
                            {rcp.paidAt && (
                              <p className="text-[10.5px] text-slate-400">{formatDateShort(rcp.paidAt)}</p>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 font-extrabold text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {formatNaira(rcp.amountKobo)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Modals */}
      <StudentCredentialSlipModal
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        slip={slip}
        studentIdLabel={terminology.studentIdLabel}
        onResetPassword={handleResetPasswordFromSlip}
      />

      <EnrollStudentModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        schoolId={schoolId}
        editingStudent={directoryStudent}
        classes={classes}
        departments={depts}
        terminology={terminology}
        isTertiary={isTertiary}
        onSaved={async () => {
          await Promise.all([refetchRecord(), refetchStudents()]);
        }}
      />

      <ReportCardPreviewModal
        reportCard={reportCard}
        onClose={() => setReportCard(null)}
      />
    </div>
  );
}
