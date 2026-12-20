"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  KeyRound,
  Layers,
  Pencil,
  Plus,
  Printer,
  Search,
  Upload,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import {
  type ImportNameMappings,
  type ImportPreviewUnknown,
  schoolAdminPortalApi,
} from "@/lib/api/school-admin.api";
import { emitEnforcementEvent } from "@/lib/api/enforcement-events";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import {
  SeatUsageBanner,
  seatUsageQueryKey,
  useSchoolSeatUsage,
} from "@/components/school-admin/SeatUsageBanner";
import {
  BulkImportInlineBanner,
  bulkImportJobsQueryKey,
  openBulkImportJob,
} from "@/components/school-admin/BulkImportJobsTracker";
import {
  EnrollStudentModal,
  StudentModalTerminology,
} from "@/components/school-admin/EnrollStudentModal";
import {
  StudentCredentialSlipData,
  StudentCredentialSlipModal,
} from "@/components/school-admin/StudentCredentialSlipModal";
import {
  resolveClassStage,
  SchoolStageKey,
  STAGE_METADATA,
} from "@/lib/utils/class-categorization";
import { STATIC_STALE_MS } from "@/lib/constants/query";
import { realEmail } from "@/lib/utils/display-email";
import { LoginSlip, normalizeLoginSlip, printLoginSlips } from "@/lib/utils/login-slips";
import {
  downloadStudentSample,
  isSpreadsheetFile,
  mapStudentSheet,
  readSheetRows,
} from "@/lib/utils/roster-import";
import { ImportRowError, LoginSlipsPanel } from "@/components/school-admin/LoginSlipsPanel";

export default function SchoolAdminStudentsPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const { data: seatUsage } = useSchoolSeatUsage(schoolId);
  const studentBucket = seatUsage?.students;
  const studentSeatsFull = Boolean(
    seatUsage?.enforced &&
      studentBucket &&
      studentBucket.limit !== null &&
      studentBucket.used >= studentBucket.limit,
  );
  const studentSeatsLeft = studentBucket?.left ?? null;

  const [search, setSearch] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [selectedStage, setSelectedStage] = useState<"ALL" | SchoolStageKey>("ALL");

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [slip, setSlip] = useState<StudentCredentialSlipData | null>(null);

  // Assign / Change Class Modal
  const [assignStudent, setAssignStudent] = useState<any | null>(null);
  const [targetAssignClassId, setTargetAssignClassId] = useState("");
  const [targetAssignDeptId, setTargetAssignDeptId] = useState("");
  const [assigningClass, setAssigningClass] = useState(false);

  // Bulk import preview state
  const [importPreview, setImportPreview] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);
  // Classes / departments named in the sheet that don't exist yet; admin maps each before import.
  const [unknownNames, setUnknownNames] = useState<{
    classes: ImportPreviewUnknown[];
    departments: ImportPreviewUnknown[];
  } | null>(null);
  const [classChoices, setClassChoices] = useState<ImportNameMappings>({});
  const [deptChoices, setDeptChoices] = useState<ImportNameMappings>({});
  const [importResult, setImportResult] = useState<{
    created: number;
    slips: LoginSlip[];
    errors: ImportRowError[];
  } | null>(null);
  const [printingClass, setPrintingClass] = useState(false);

  const { data: dashboard } = useQuery({
    queryKey: ["web", "school-admin", "dashboard", schoolId],
    queryFn: () => schoolAdminPortalApi.dashboard(schoolId),
    enabled: Boolean(schoolId),
  });

  const { data: termRes } = useQuery({
    queryKey: ["web", "school-admin", "terminology", schoolId],
    queryFn: () => schoolAdminPortalApi.terminology(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: hierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: studentsRes, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "students", schoolId, search, selectedDeptId, classFilter],
    queryFn: () =>
      schoolAdminPortalApi.students(schoolId, {
        search: search.trim() || undefined,
        departmentId: selectedDeptId || undefined,
        classId: classFilter || undefined,
        limit: 80,
      }),
    enabled: Boolean(schoolId),
  });

  const terminology: StudentModalTerminology = termRes?.terminology ||
    dashboard?.terminology || {
      departmentLabel: "Department",
      levelLabel: "Class / Level",
      studentIdLabel: "Admission / ID No",
    };

  const institutionType = String(
    termRes?.institutionType || dashboard?.institutionType || "",
  ).toUpperCase();
  const isTertiary = [
    "UNIVERSITY",
    "POLYTECHNIC",
    "COLLEGE_OF_EDUCATION",
    "TERTIARY",
  ].includes(institutionType);
  const schoolCode =
    dashboard?.school?.schoolCode || user?.schoolCode || undefined;
  const schoolName: string | undefined = dashboard?.school?.name || undefined;

  const classes = useMemo(() => hierarchy?.allClasses || [], [hierarchy]);
  const depts = useMemo(
    () => [
      ...(hierarchy?.academicUnits || []).flatMap((u: any) => u.departments || []),
      ...(hierarchy?.unassignedDepartments || []),
    ],
    [hierarchy],
  );
  const students = studentsRes?.students || [];

  const availableStages = useMemo(() => {
    const stages = new Set<SchoolStageKey>();
    classes.forEach((c: any) => {
      stages.add(resolveClassStage(c.name, c.levelCode, institutionType));
    });
    return Array.from(stages).sort(
      (a, b) => STAGE_METADATA[a].order - STAGE_METADATA[b].order,
    );
  }, [classes, institutionType]);

  const stageFilteredClasses = useMemo(() => {
    if (selectedStage === "ALL") return classes;
    return classes.filter(
      (c: any) => resolveClassStage(c.name, c.levelCode, institutionType) === selectedStage,
    );
  }, [classes, selectedStage, institutionType]);

  const openViewCredentials = (st: any) => {
    setSlip({
      userId: st.user?.id,
      fullName: st.user?.fullName,
      schoolCode,
      loginId: st.user?.loginId || st.matricOrAdmissionNo,
      matricOrAdmissionNo: st.matricOrAdmissionNo,
      email: st.user?.email,
      level: st.schoolClass?.name || st.level,
      parentLinkCode: st.parentLinkCode ?? null,
      schoolName,
      initialPassword: "",
      avatarUrl: st.user?.avatarUrl || null,
    });
  };

  const handleResetPasswordFromSlip = async (userId: string) => {
    try {
      const res = await schoolAdminPortalApi.resetMemberPassword(schoolId, userId);
      const nextSlip = res.credentialSlip || res;
      setSlip((prev) => ({
        ...(prev || {}),
        ...nextSlip,
        schoolCode: nextSlip.schoolCode || prev?.schoolCode || schoolCode,
        email: nextSlip.email || prev?.email,
        parentLinkCode: nextSlip.parentLinkCode ?? prev?.parentLinkCode,
        avatarUrl: prev?.avatarUrl,
        userId,
      }));
      toast.success("New temporary password generated!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !schoolId) return;
    // Sheets with a header row are mapped here so guardian columns come through;
    // PDFs and headerless sheets go to the server's smart parser.
    if (isSpreadsheetFile(file)) {
      void (async () => {
        try {
          const mapped = mapStudentSheet(await readSheetRows(file));
          if (mapped) {
            if (!mapped.length) {
              toast.error("No student rows found in this file.");
              return;
            }
            setImportResult(null);
            setImportPreview(mapped);
            toast.success(`Read ${mapped.length} students from ${file.name}`);
          } else {
            parseOnServer(file);
          }
        } catch {
          parseOnServer(file);
        }
      })();
      return;
    }
    parseOnServer(file);
  };

  const parseOnServer = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = String(reader.result || "");
      const fileBase64 = raw.includes(",") ? raw.split(",")[1] : raw;
      try {
        const res = await schoolAdminPortalApi.parseImportFile(schoolId, {
          fileBase64,
          fileName: file.name,
          mimeType: file.type,
        });
        setImportPreview(res.parsedStudents || []);
        toast.success(`Parsed ${res.readyCount ?? res.parsedStudents?.length ?? 0} students from file`);
      } catch (err) {
        toast.error(extractWebApiError(err));
      }
    };
    reader.readAsDataURL(file);
  };

  const openStudentSeatLimitModal = (adding = 1) => {
    const limit = studentBucket?.limit ?? 0;
    const used = studentBucket?.used ?? 0;
    const left = studentBucket?.left ?? 0;
    const planLabel = seatUsage?.planName || "Current Plan";
    const msg =
      adding > 1 && left > 0
        ? `You're adding ${adding} students but your plan (${planLabel}) has only ${left} student seat${left === 1 ? "" : "s"} left (${used} of ${limit} used). Remove some rows or ask StudentSpark to upgrade your plan.`
        : `Your plan (${planLabel}) allows ${limit.toLocaleString()} student seat${limit === 1 ? "" : "s"} and all are in use. Remove an inactive student or ask StudentSpark to upgrade your plan.`;
    emitEnforcementEvent({
      kind: "SEAT_LIMIT",
      code: "SEAT_LIMIT_REACHED",
      title: "Plan Seat Limit Reached",
      message: msg,
      seatKind: "students",
      used,
      limit,
      left,
      planName: seatUsage?.planName ?? null,
    });
  };

  const bulkExceedsSeats = Boolean(
    seatUsage?.enforced &&
      studentSeatsLeft !== null &&
      importPreview.length > studentSeatsLeft,
  );

  /** Step 1: check the sheet's class / department names before anything is created. */
  const handleConfirmImport = async () => {
    if (!importPreview.length || !schoolId || importing) return;
    if (bulkExceedsSeats) {
      openStudentSeatLimitModal(importPreview.length);
      return;
    }
    setImporting(true);
    try {
      const preview = await schoolAdminPortalApi.previewStudentImport(
        schoolId,
        importPreview.map((r) => ({
          className: r.className || undefined,
          departmentName: r.departmentName || r.departmentCode || undefined,
        })),
      );
      const unknownClasses = preview?.unknownClasses || [];
      const unknownDepartments = preview?.unknownDepartments || [];
      if (unknownClasses.length || unknownDepartments.length) {
        setClassChoices(Object.fromEntries(unknownClasses.map((u) => [u.name, "CREATE"])));
        setDeptChoices(Object.fromEntries(unknownDepartments.map((u) => [u.name, "CREATE"])));
        setUnknownNames({ classes: unknownClasses, departments: unknownDepartments });
        setImporting(false);
        return;
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
      setImporting(false);
      return;
    }
    await submitImport({}, {});
  };

  /** Step 2: queue the import with a mapping for every unknown name (known names need none). */
  const submitImport = async (
    classMappings: ImportNameMappings,
    departmentMappings: ImportNameMappings,
  ) => {
    if (!importPreview.length || !schoolId) return;
    setImporting(true);
    try {
      const rows = importPreview.map((r) => {
        const { departmentCode, ...rest } = r;
        const departmentName = r.departmentName || departmentCode || undefined;
        return { ...rest, departmentName };
      });
      const res = await schoolAdminPortalApi.bulkImportStudents(schoolId, rows, {
        classMappings,
        departmentMappings,
      });
      setUnknownNames(null);
      if (res?.queued && res?.jobId) {
        const submittedCount = importPreview.length;
        setImportPreview([]);
        await queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(schoolId) });
        toast.info(
          `Importing ${submittedCount} student${submittedCount === 1 ? "" : "s"} in the background — you can continue working.`,
          {
            duration: 8000,
            action: {
              label: "View progress",
              onClick: () => openBulkImportJob(res.jobId),
            },
          },
        );
        return;
      }
      const rawSlips: any[] = res?.slips || res?.credentialSlips || [];
      const slips = rawSlips.map((sl) =>
        normalizeLoginSlip(sl, { kind: "student", schoolCode, schoolName }),
      );
      const errors: ImportRowError[] = (res?.errors || []).map((er: any) => ({
        ...er,
        // Errors report the sheet row (sourceRow) when one was sent, else the 1-based position.
        fullName:
          er.fullName ||
          (importPreview.find((r) => r.sourceRow === er.row) ?? importPreview[(er.row ?? 0) - 1])
            ?.fullName,
      }));
      const created = res?.created ?? res?.createdCount ?? res?.importedCount ?? slips.length;
      if (errors.length) {
        toast.warning(`Imported ${created} students. ${errors.length} row(s) need fixing.`);
      } else {
        toast.success(res?.message || `Imported ${created} students!`);
      }
      setImportResult({ created, slips, errors });
      setImportPreview([]);
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) }),
      ]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setImporting(false);
    }
  };

  const selectedClassName = classes.find((c: any) => c.id === classFilter)?.name || "";

  const handlePrintClassSlips = async () => {
    if (!classFilter || !schoolId || printingClass) return;
    setPrintingClass(true);
    try {
      const res = await schoolAdminPortalApi.students(schoolId, { classId: classFilter, limit: 300 });
      const list: any[] = res?.students || [];
      if (!list.length) {
        toast.error("No students in this class yet.");
        return;
      }
      const slips = list.map((st) =>
        normalizeLoginSlip(
          {
            fullName: st.user?.fullName,
            loginId: st.user?.loginId || st.matricOrAdmissionNo,
            parentLinkCode: st.parentLinkCode,
            className: st.schoolClass?.name || st.level,
          },
          { kind: "student", schoolCode, schoolName },
        ),
      );
      if (!printLoginSlips(slips, { mode: "class", title: `${selectedClassName} login slips` })) {
        toast.error("Please allow popups to print the slips.");
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setPrintingClass(false);
    }
  };

  const handleSaveClassAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignStudent || !schoolId || assigningClass) return;
    setAssigningClass(true);
    try {
      await schoolAdminPortalApi.assignStudentClass(schoolId, assignStudent.id, {
        classId: targetAssignClassId || undefined,
        departmentId: targetAssignDeptId || undefined,
      });
      toast.success("Class & department assignment saved!");
      setAssignStudent(null);
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setAssigningClass(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Student Directory & Onboarding"
        title="Students & Bulk Import"
        subtitle={`Manage enrolled scholars (${students.length} shown), inspect login credentials, or batch import CSV / Excel sheets.`}
        actions={
          <div className="flex flex-wrap gap-2">
          <button
            data-tour="students-sample"
            type="button"
            onClick={() =>
              void downloadStudentSample({
                classes: classes.map((c: any) => String(c?.name || "")).filter(Boolean),
                departments: depts.map((d: any) => String(d?.name || "")).filter(Boolean),
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            title="Download a sample Excel file to fill in and import"
          >
            <Download className="h-4 w-4" />
            Download sample
          </button>
          {classFilter && (
            <button
              type="button"
              disabled={printingClass}
              onClick={handlePrintClassSlips}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              title="Login ID + parent code for every student in this class. Passwords can't be reprinted."
            >
              <Printer className="h-4 w-4" />
              {printingClass ? "Preparing..." : `Print ${selectedClassName || "class"} slips`}
            </button>
          )}
          <button
            data-tour="students-enroll"
            type="button"
            onClick={() => {
              if (studentSeatsFull) {
                openStudentSeatLimitModal(1);
                return;
              }
              setEditingStudent(null);
              setEnrollOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer ${
              studentSeatsFull
                ? "bg-rose-600 hover:bg-rose-500"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            <Plus className="h-4 w-4" />
            {studentSeatsFull ? "Seat Limit Reached" : "Enroll Student"}
          </button>
          </div>
        }
      />

      <SeatUsageBanner schoolId={schoolId} kind="students" />

      <BulkImportInlineBanner schoolId={schoolId} kind="STUDENTS" />

      {/* Search, Class Filter & Bulk File Import Bar */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div data-tour="students-search" className="lg:col-span-8 flex flex-col sm:flex-row gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-4 shadow-xs">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search student name, ${terminology.studentIdLabel}, or email...`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs sm:w-52"
          >
            <option value="">All Classes / Levels</option>
            {stageFilteredClasses.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <label
          data-tour="students-bulk-import"
          onClick={(e) => {
            if (studentSeatsFull) {
              e.preventDefault();
              openStudentSeatLimitModal(1);
            }
          }}
          className="lg:col-span-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-dashed border-emerald-400/70 dark:border-emerald-600/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 hover:bg-emerald-50 dark:hover:bg-emerald-950/35 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Upload className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Bulk CSV / Excel / PDF Import
              </p>
              <p className="truncate text-[11px] text-slate-500">
                Upload .csv, .xlsx or .pdf. Emails are optional.
              </p>
            </div>
          </div>
          <input
            type="file"
            accept=".csv,.xlsx,.xls,.pdf"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>

      {/* Stage & Department Filter Chips (mirrors mobile directory) */}
      {(depts.length > 0 || (!isTertiary && availableStages.length > 1)) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!isTertiary && availableStages.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedStage("ALL");
                  setClassFilter("");
                }}
                className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                  selectedStage === "ALL"
                    ? "bg-slate-800 text-white dark:bg-white dark:text-slate-900"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                All Stages
              </button>
              {availableStages.map((st) => {
                const active = selectedStage === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setSelectedStage(active ? "ALL" : st);
                      setClassFilter("");
                    }}
                    className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {STAGE_METADATA[st].shortLabel}
                  </button>
                );
              })}
            </>
          )}
          {depts.length > 0 && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <button
                type="button"
                onClick={() => setSelectedDeptId("")}
                className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                  selectedDeptId === ""
                    ? "bg-emerald-600 text-white"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                All {terminology.departmentLabel}s
              </button>
              {depts.map((d: any) => {
                const active = selectedDeptId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDeptId(active ? "" : d.id)}
                    className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {d.code || d.name}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Bulk Import Preview Banner */}
      {importPreview.length > 0 && (
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/60 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {importPreview.length} Students Ready for Bulk Import
              </h3>
              <p className="text-xs text-slate-500">
                Review first rows below before committing accounts & generating slips.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setImportPreview([])}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={importing || bulkExceedsSeats}
                onClick={handleConfirmImport}
                className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {importing ? "Importing..." : `Import All (${importPreview.length})`}
              </button>
            </div>
          </div>
          {bulkExceedsSeats && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                All-or-nothing import blocked: this sheet has {importPreview.length} rows, but your{" "}
                {seatUsage?.planName || "plan"} has only {studentSeatsLeft} student seat
                {studentSeatsLeft === 1 ? "" : "s"} left ({studentBucket?.used} of{" "}
                {studentBucket?.limit} used). Remove extra rows or request a plan upgrade.
              </span>
            </div>
          )}
          <div className="max-h-48 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-2.5">Full Name</th>
                  <th className="p-2.5">ID / Matric</th>
                  <th className="p-2.5">Class</th>
                  <th className="p-2.5">Email</th>
                  <th className="p-2.5">Guardian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {importPreview.slice(0, 15).map((r: any, i: number) => (
                  <tr key={i}>
                    <td className="p-2.5 font-semibold">{r.fullName}</td>
                    <td className="p-2.5 font-mono">
                      {r.matricOrAdmissionNo || (
                        <span className="font-sans font-bold text-rose-600">Missing</span>
                      )}
                    </td>
                    <td className="p-2.5">{r.className || r.level || "—"}</td>
                    <td className="p-2.5 text-slate-500">{r.email || "No email"}</td>
                    <td className="p-2.5 text-slate-500">
                      {r.guardianName || r.guardianPhone
                        ? [r.guardianName, r.guardianPhone].filter(Boolean).join(" · ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Unknown classes / departments: create or map each before importing */}
      <ModalDialog
        open={Boolean(unknownNames)}
        onClose={() => {
          if (!importing) setUnknownNames(null);
        }}
        title={
          unknownNames?.classes.length && unknownNames.departments.length
            ? "These classes and departments don't exist yet"
            : unknownNames?.classes.length
              ? "These classes don't exist yet"
              : "These departments don't exist yet"
        }
        subtitle="Choose what to do with each one. Nothing is imported until you confirm."
        maxWidthClass="max-w-2xl"
      >
        {unknownNames && (
          <div className="space-y-5 text-xs">
            {(
              [
                {
                  key: "classes",
                  heading: "Classes",
                  items: unknownNames.classes,
                  existing: classes,
                  choices: classChoices,
                  setChoices: setClassChoices,
                },
                {
                  key: "departments",
                  heading: "Departments",
                  items: unknownNames.departments,
                  existing: depts,
                  choices: deptChoices,
                  setChoices: setDeptChoices,
                },
              ] as const
            ).map(({ key, heading, items, existing, choices, setChoices }) =>
              items.length ? (
                <div key={key} className="space-y-2">
                  <p className="font-bold text-slate-700 dark:text-slate-200">{heading}</p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {items.map((u) => {
                      const suggestedIds = new Set(u.suggestions.map((sg) => sg.id));
                      const others = (existing as Array<{ id?: string; name?: string }>).filter(
                        (opt) => opt?.id && !suggestedIds.has(opt.id),
                      );
                      return (
                        <div
                          key={u.name}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              &ldquo;{u.name}&rdquo;
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {u.count} row{u.count === 1 ? "" : "s"}
                            </p>
                          </div>
                          <select
                            value={choices[u.name] ?? "CREATE"}
                            onChange={(e) =>
                              setChoices((prev) => ({ ...prev, [u.name]: e.target.value }))
                            }
                            className="w-full sm:w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                          >
                            <option value="CREATE">Create &ldquo;{u.name}&rdquo;</option>
                            {u.suggestions.length > 0 && (
                              <optgroup label="Did you mean">
                                {u.suggestions.map((sg) => (
                                  <option key={sg.id} value={sg.id}>
                                    {sg.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {others.length > 0 && (
                              <optgroup label={`All existing ${heading.toLowerCase()}`}>
                                {others.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null,
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setUnknownNames(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() =>
                  void submitImport(
                    Object.fromEntries(
                      unknownNames.classes.map((u) => [u.name, classChoices[u.name] || "CREATE"]),
                    ),
                    Object.fromEntries(
                      unknownNames.departments.map((u) => [u.name, deptChoices[u.name] || "CREATE"]),
                    ),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {importing ? "Importing..." : `Continue import (${importPreview.length})`}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Bulk import results: created count, per-row errors, printable slips */}
      <ModalDialog
        open={Boolean(importResult)}
        onClose={() => setImportResult(null)}
        title="Bulk import results"
        subtitle="Print the login slips now. Temporary passwords can't be shown again."
        maxWidthClass="max-w-3xl"
      >
        {importResult && (
          <LoginSlipsPanel
            slips={importResult.slips}
            errors={importResult.errors}
            createdCount={importResult.created}
            fileBase="student-login-slips"
            title="Student login slips"
          />
        )}
      </ModalDialog>

      {/* Credential Slip Modal (with View Credentials + Reset inside) */}
      <StudentCredentialSlipModal
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        slip={slip}
        studentIdLabel={terminology.studentIdLabel}
        onResetPassword={handleResetPasswordFromSlip}
      />

      {/* Register / Edit Student Modal (1:1 with mobile app) */}
      <EnrollStudentModal
        open={enrollOpen}
        onClose={() => {
          setEnrollOpen(false);
          setEditingStudent(null);
        }}
        schoolId={schoolId}
        editingStudent={editingStudent}
        classes={classes}
        departments={depts}
        terminology={terminology}
        isTertiary={isTertiary}
        onSaved={async (result) => {
          if (result.credentialSlip) {
            setSlip({
              ...result.credentialSlip,
              schoolCode: result.credentialSlip.schoolCode || schoolCode,
            });
          }
          await Promise.all([
            refetch(),
            queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) }),
          ]);
        }}
      />

      {/* Quick Assign / Change Class Modal */}
      <ModalDialog
        open={Boolean(assignStudent)}
        onClose={() => setAssignStudent(null)}
        title={`Assign ${terminology.levelLabel} & ${terminology.departmentLabel}`}
        subtitle={
          assignStudent
            ? `${assignStudent.user?.fullName} (${assignStudent.matricOrAdmissionNo})`
            : undefined
        }
      >
        <form onSubmit={handleSaveClassAssignment} className="space-y-4 text-xs">
          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300">
              1. Select {terminology.levelLabel}
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {classes.map((c: any) => {
                const active = targetAssignClassId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setTargetAssignClassId(c.id);
                      if (c.departmentId) setTargetAssignDeptId(c.departmentId);
                    }}
                    className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          {depts.length > 0 && (
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">
                2. Select {terminology.departmentLabel}
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {depts.map((d: any) => {
                  const active = targetAssignDeptId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setTargetAssignDeptId(active ? "" : d.id)}
                      className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      }`}
                    >
                      {d.name} ({d.code})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={assigningClass}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {assigningClass ? "Saving..." : "Save Class Placement"}
          </button>
        </form>
      </ModalDialog>

      {/* Roster Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-6">
            <DataTableSkeleton rows={6} />
          </div>
        ) : students.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Users}
              title="No students match your filter"
              description="Enroll a student individually or upload a CSV / Excel file to populate your roster."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="p-3.5">Student</th>
                  <th className="p-3.5">Matric / ID</th>
                  <th className="p-3.5">Class / Level</th>
                  <th className="p-3.5">Department</th>
                  <th className="p-3.5">Guardian</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {students.map((st: any) => (
                  <tr
                    key={st.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar
                          avatarUrl={st.user?.avatarUrl}
                          name={st.user?.fullName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">
                            {st.user?.fullName}
                            {st.age ? (
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                ({st.age} yrs)
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {realEmail(st.user?.email) || st.user?.loginId || "No email"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-slate-600 dark:text-slate-300">
                      {st.matricOrAdmissionNo}
                    </td>
                    <td className="p-3.5">
                      <StatusBadge
                        status={st.schoolClass?.name || st.level || "Unassigned"}
                        variant={st.schoolClass?.name ? "indigo" : "neutral"}
                      />
                    </td>
                    <td className="p-3.5 text-slate-500">
                      {st.department?.name || "General"}
                    </td>
                    <td className="p-3.5 text-slate-500">
                      {st.guardianName ? (
                        <div>
                          <p className="font-medium text-slate-700 dark:text-slate-300">
                            {st.guardianName}
                          </p>
                          {st.guardianPhone && (
                            <p className="text-[11px] text-slate-400">{st.guardianPhone}</p>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudent(st);
                            setEnrollOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit student profile"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAssignStudent(st);
                            setTargetAssignClassId(st.schoolClass?.id || "");
                            setTargetAssignDeptId(st.department?.id || "");
                          }}
                          className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Layers className="h-3 w-3" />
                          {st.schoolClass?.name ? "Class" : "Assign"}
                        </button>
                        {st.user?.id && (
                          <button
                            type="button"
                            onClick={() => openViewCredentials(st)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
                            title="View student login credentials"
                          >
                            <KeyRound className="h-3 w-3" />
                            View Credentials
                          </button>
                        )}
                        <Link
                          href={`/school-admin/students/${st.id}`}
                          className="rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 inline-flex items-center gap-1"
                        >
                          Dossier
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
