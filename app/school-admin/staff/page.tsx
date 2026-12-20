"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { communitiesApi } from "@/lib/api/student-social-campus.api";
import { emitEnforcementEvent } from "@/lib/api/enforcement-events";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ImagePickerField } from "@/components/ui/ImagePickerField";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import {
  SeatUsageBanner,
  seatUsageQueryKey,
  useSchoolSeatUsage,
} from "@/components/school-admin/SeatUsageBanner";
import {
  MemberCredentialSlipData,
  MemberCredentialSlipModal,
} from "@/components/school-admin/MemberCredentialSlipModal";
import { StaffAssignmentFields } from "@/components/school-admin/StaffAssignmentFields";
import { BulkImportTeachersModal } from "@/components/school-admin/BulkImportTeachersModal";
import { BulkImportInlineBanner } from "@/components/school-admin/BulkImportJobsTracker";
import { getTodayIsoDate } from "@/lib/utils/format";
import { validateRealEmail } from "@/lib/utils/email-validation";
import { displayEmail, realEmail } from "@/lib/utils/display-email";
import {
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_TYPE_OPTIONS,
  formatShortDate,
  GENDER_OPTIONS,
  K12_TITLE_OPTIONS,
  TERTIARY_DEGREE_OPTIONS,
  TERTIARY_TITLE_OPTIONS,
} from "@/lib/utils/staff-constants";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function SchoolAdminStaffPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  // userId of the staff member whose DM is being opened (shows a spinner on that card)
  const [startingChatUserId, setStartingChatUserId] = useState<string | null>(null);
  const { data: seatUsage } = useSchoolSeatUsage(schoolId);
  const staffBucket = seatUsage?.staff;
  const staffSeatsFull = Boolean(
    seatUsage?.enforced &&
      staffBucket &&
      staffBucket.limit !== null &&
      staffBucket.used >= staffBucket.limit,
  );

  // Directory filters (mirrors mobile staff.tsx)
  const [search, setSearch] = useState("");
  const [assignFilter, setAssignFilter] = useState<"ALL" | "ASSIGNED" | "UNASSIGNED">("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [eduFilter, setEduFilter] = useState("ALL");

  // Credential slip modal
  const [slip, setSlip] = useState<MemberCredentialSlipData | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  // Create Staff Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [role, setRole] = useState<"TEACHER" | "SCHOOL_FINANCE">("TEACHER");
  const [fullName, setFullName] = useState("");
  const [staffIdInput, setStaffIdInput] = useState("");
  const [title, setTitle] = useState("Teacher");
  const [email, setEmail] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [qualificationDetails, setQualificationDetails] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [gender, setGender] = useState("");
  const [employmentType, setEmploymentType] = useState("Full-Time");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [address, setAddress] = useState("");
  const [dateHired, setDateHired] = useState("");
  const [createFormClassIds, setCreateFormClassIds] = useState<string[]>([]);
  const [createHandlesAllSubjects, setCreateHandlesAllSubjects] = useState(false);
  const [createAssignedClassIds, setCreateAssignedClassIds] = useState<string[]>([]);
  const [createAssignedSubjectIds, setCreateAssignedSubjectIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Assign Classes & Subjects Modal state
  const [assignStaff, setAssignStaff] = useState<any | null>(null);
  const [assignedClassIds, setAssignedClassIds] = useState<string[]>([]);
  const [assignedSubjectIds, setAssignedSubjectIds] = useState<string[]>([]);
  const [formClassIds, setFormClassIds] = useState<string[]>([]);
  const [handlesAllSubjects, setHandlesAllSubjects] = useState(false);
  const [savingAssignments, setSavingAssignments] = useState(false);

  // Quick-Create Subject helper state (shared across Create & Assign modals)
  const [quickSubjectName, setQuickSubjectName] = useState("");
  const [quickSubjectClassId, setQuickSubjectClassId] = useState("");
  const [creatingQuickSubject, setCreatingQuickSubject] = useState(false);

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

  const { data: hierarchy, refetch: refetchHierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: staffRes, isLoading, refetch: refetchStaff } = useQuery({
    queryKey: ["web", "school-admin", "staff", schoolId],
    queryFn: () => schoolAdminPortalApi.staff(schoolId),
    enabled: Boolean(schoolId),
  });

  const terminology = termRes?.terminology ||
    dashboard?.terminology || {
      unitLabel: "Section",
      departmentLabel: "Department",
      levelLabel: "Class",
      courseLabel: "Subject",
      educatorLabel: "Teacher",
      studentIdLabel: "Admission No",
    };

  const isTertiary =
    String(terminology.educatorLabel || "").toLowerCase() !== "teacher";
  const schoolCode = dashboard?.school?.schoolCode || user?.schoolCode || undefined;

  useEffect(() => {
    setTitle((prev) => {
      if (isTertiary && prev === "Teacher") return "Lecturer";
      if (!isTertiary && prev === "Lecturer") return "Teacher";
      return prev;
    });
  }, [isTertiary]);

  const rawStaffList: any[] = useMemo(
    () => staffRes?.staff || staffRes?.teachers || [],
    [staffRes],
  );
  const academicUnits: any[] = useMemo(() => hierarchy?.academicUnits || [], [hierarchy]);
  const departments: any[] = useMemo(
    () => [
      ...academicUnits.flatMap((u: any) => u.departments || []),
      ...(hierarchy?.unassignedDepartments || []),
    ],
    [academicUnits, hierarchy],
  );
  const allClasses: any[] = useMemo(() => hierarchy?.allClasses || [], [hierarchy]);
  const allSubjects: any[] = useMemo(() => hierarchy?.allSubjects || [], [hierarchy]);

  const modalDepartments = useMemo(() => {
    if (!facultyId) return departments;
    const unit = academicUnits.find((u: any) => u.id === facultyId);
    return unit?.departments || departments.filter((d: any) => d.unitId === facultyId);
  }, [academicUnits, departments, facultyId]);

  const availableEduFilters = useMemo(() => {
    const set = new Set<string>();
    rawStaffList.forEach((s) => {
      if (s.educationLevel) set.add(s.educationLevel);
    });
    return Array.from(set).sort();
  }, [rawStaffList]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawStaffList.filter((s) => {
      if (deptFilter !== "ALL" && s.departmentId !== deptFilter && s.department?.id !== deptFilter) {
        return false;
      }
      if (eduFilter !== "ALL" && s.educationLevel !== eduFilter) {
        return false;
      }
      const hasAssignment =
        (s.assignedClasses?.length || 0) > 0 ||
        (s.assignedSubjects?.length || 0) > 0;
      if (assignFilter === "ASSIGNED" && !hasAssignment) return false;
      if (assignFilter === "UNASSIGNED" && hasAssignment) return false;

      if (!q) return true;
      return (
        (s.user?.fullName || "").toLowerCase().includes(q) ||
        (s.staffId || "").toLowerCase().includes(q) ||
        (s.title || "").toLowerCase().includes(q) ||
        (s.user?.email || "").toLowerCase().includes(q) ||
        (s.phoneNumber || "").toLowerCase().includes(q) ||
        (s.educationLevel || "").toLowerCase().includes(q) ||
        (s.specialization || "").toLowerCase().includes(q) ||
        (s.department?.name || "").toLowerCase().includes(q) ||
        (s.assignedClasses || []).some((c: any) => (c.name || "").toLowerCase().includes(q)) ||
        (s.assignedSubjects || []).some((sub: any) => (sub.name || "").toLowerCase().includes(q))
      );
    });
  }, [rawStaffList, search, deptFilter, eduFilter, assignFilter]);

  const resetCreateForm = () => {
    setPhotoFile(null);
    setRole("TEACHER");
    setFullName("");
    setStaffIdInput("");
    setTitle(isTertiary ? "Lecturer" : "Teacher");
    setEmail("");
    setFacultyId("");
    setDepartmentId("");
    setEducationLevel("");
    setQualificationDetails("");
    setSpecialization("");
    setPhoneNumber("");
    setGender("");
    setEmploymentType("Full-Time");
    setYearsOfExperience("");
    setAddress("");
    setDateHired("");
    setCreateFormClassIds([]);
    setCreateHandlesAllSubjects(false);
    setCreateAssignedClassIds([]);
    setCreateAssignedSubjectIds([]);
    setQuickSubjectName("");
    setQuickSubjectClassId(allClasses[0]?.id || "");
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId || submitting) return;

    if (!fullName.trim()) {
      toast.error("Please enter the staff member's full name.");
      return;
    }

    // Email is optional: staff without one sign in with their staff ID + slip password.
    const emailErr = email.trim() ? validateRealEmail(email, "Staff email") : null;
    if (emailErr) {
      toast.error(emailErr);
      return;
    }

    const parsedYears =
      yearsOfExperience.trim().length > 0
        ? Number.parseInt(yearsOfExperience.trim(), 10)
        : undefined;
    if (
      yearsOfExperience.trim().length > 0 &&
      (Number.isNaN(parsedYears as number) || (parsedYears as number) < 0)
    ) {
      toast.error("Years of experience must be a valid non-negative number.");
      return;
    }

    const todayIso = getTodayIsoDate();
    if (dateHired && dateHired < todayIso) {
      toast.error("Date hired cannot be in the past.");
      return;
    }

    setSubmitting(true);
    try {
      const derivedSubjectClassIds = Array.from(
        new Set(
          createAssignedSubjectIds
            .map((sid) => allSubjects.find((s: any) => s.id === sid)?.classId)
            .filter((cid): cid is string => Boolean(cid)),
        ),
      );
      const effectiveAssignedClasses =
        role === "SCHOOL_FINANCE"
          ? []
          : isTertiary
            ? derivedSubjectClassIds
            : createAssignedClassIds.length > 0
              ? createAssignedClassIds
              : createHandlesAllSubjects && createFormClassIds.length > 0
                ? createFormClassIds
                : [];

      const res = await schoolAdminPortalApi.createStaff(schoolId, {
        fullName: fullName.trim(),
        role,
        staffId: staffIdInput.trim() || undefined,
        title:
          title.trim() ||
          (role === "SCHOOL_FINANCE"
            ? "Bursar"
            : terminology.educatorLabel || "Teacher"),
        email: email.trim() || undefined,
        departmentId: departmentId || undefined,
        specialization: specialization.trim() || undefined,
        educationLevel: educationLevel.trim() || undefined,
        qualificationDetails: qualificationDetails.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        gender: gender.trim() || undefined,
        address: address.trim() || undefined,
        employmentType: employmentType.trim() || undefined,
        yearsOfExperience: parsedYears,
        dateHired: dateHired || undefined,
        handlesAllSubjects: role === "TEACHER" && !isTertiary ? createHandlesAllSubjects : false,
        formClassIds:
          role === "TEACHER" && !isTertiary && createFormClassIds.length > 0
            ? createFormClassIds
            : undefined,
        assignedClassIds:
          effectiveAssignedClasses.length > 0 ? effectiveAssignedClasses : undefined,
        assignedSubjectIds:
          role === "TEACHER" && createAssignedSubjectIds.length > 0
            ? createAssignedSubjectIds
            : undefined,
      });

      const newUserId =
        res?.teacherProfile?.userId ||
        res?.teacherProfile?.user?.id ||
        res?.user?.id ||
        null;
      let uploadedAvatarUrl: string | null = null;
      if (photoFile && newUserId) {
        try {
          const avRes = await schoolAdminPortalApi.uploadMemberAvatar(
            schoolId,
            newUserId,
            photoFile,
          );
          uploadedAvatarUrl = avRes?.avatarUrl ?? avRes?.avatar_url ?? null;
        } catch (avErr) {
          toast.warning(`Account created, but photo upload failed: ${extractWebApiError(avErr)}`);
        }
      }

      const nextSlip = res.credentialSlip || res;
      setSlip({
        ...nextSlip,
        schoolCode: nextSlip.schoolCode || schoolCode,
        email: nextSlip.email || email.trim() || undefined,
        title: title.trim() || role,
        userId: newUserId || undefined,
        avatarUrl: uploadedAvatarUrl,
      });
      setModalOpen(false);
      resetCreateForm();
      toast.success("Staff member provisioned & credential slip ready!");
      await Promise.all([
        refetchStaff(),
        queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) }),
      ]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCreateSubject = async (
    presetName?: string,
    mode: "create" | "assign" = "assign",
  ) => {
    const targetName = (presetName || quickSubjectName).trim();
    const currentClassIds =
      mode === "create" ? createAssignedClassIds : assignedClassIds;
    const targetClassId =
      quickSubjectClassId || currentClassIds[0] || allClasses[0]?.id || "";
    if (!targetName) {
      toast.error(`Enter or pick a ${terminology.courseLabel.toLowerCase()} name.`);
      return;
    }
    if (!targetClassId) {
      toast.error(`Create at least one ${terminology.levelLabel} first.`);
      return;
    }
    setCreatingQuickSubject(true);
    try {
      const clsObj = allClasses.find((c: any) => c.id === targetClassId);
      const shortPrefix = targetName.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "SUB";
      const clsCode = String(clsObj?.levelCode || clsObj?.name || "101")
        .replace(/\s+/g, "")
        .toUpperCase();
      const res: any = await schoolAdminPortalApi.createSubject(schoolId, {
        name: targetName,
        courseCode: `${shortPrefix}-${clsCode}`,
        creditUnits: isTertiary ? 3 : 1,
        classId: targetClassId,
        departmentId:
          clsObj?.departmentId ||
          (mode === "create" ? departmentId : assignStaff?.departmentId) ||
          undefined,
      });
      await refetchHierarchy();
      const createdSubId = res?.subject?.id || res?.id;
      if (createdSubId) {
        if (mode === "create") {
          setCreateAssignedSubjectIds((prev) =>
            prev.includes(createdSubId) ? prev : [...prev, createdSubId],
          );
          setCreateAssignedClassIds((prev) =>
            prev.includes(targetClassId) ? prev : [...prev, targetClassId],
          );
        } else {
          setAssignedSubjectIds((prev) =>
            prev.includes(createdSubId) ? prev : [...prev, createdSubId],
          );
          setAssignedClassIds((prev) =>
            prev.includes(targetClassId) ? prev : [...prev, targetClassId],
          );
        }
        setQuickSubjectName("");
        toast.success(`Added ${targetName}!`);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCreatingQuickSubject(false);
    }
  };

  const openAssignModal = (st: any) => {
    setAssignStaff(st);
    setAssignedClassIds((st.assignedClasses || []).map((c: any) => c.id));
    setAssignedSubjectIds((st.assignedSubjects || []).map((s: any) => s.id));
    setFormClassIds((st.formClasses || []).map((c: any) => c.id));
    setHandlesAllSubjects(Boolean(st.handlesAllSubjects));
    setQuickSubjectClassId(allClasses[0]?.id || "");
  };

  const handleSaveQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignStaff || !schoolId || savingAssignments) return;
    setSavingAssignments(true);
    try {
      await schoolAdminPortalApi.assignStaffCourses(schoolId, assignStaff.id, {
        classIds: assignedClassIds,
        subjectIds: assignedSubjectIds,
        formClassIds,
        handlesAllSubjects: isTertiary ? false : handlesAllSubjects,
      });
      toast.success("Class, subject & Form Teacher assignments saved!");
      setAssignStaff(null);
      await refetchStaff();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingAssignments(false);
    }
  };

  const handleViewCredentials = (st: any) => {
    setSlip({
      userId: st.user?.id,
      fullName: st.user?.fullName,
      schoolCode,
      staffId: st.staffId,
      loginId: st.user?.loginId || st.staffId,
      email: st.user?.email,
      title: st.title,
      initialPassword: "",
      avatarUrl: st.user?.avatarUrl || null,
    });
  };

  // Open (or create) a direct-message conversation with this staff member's user account,
  // then jump straight into it on the Communities DMs tab.
  const handleStartChat = async (st: { user?: { id?: string } | null; userId?: string }) => {
    const recipientId: string | undefined = st.user?.id || st.userId;
    if (!recipientId || startingChatUserId) return;
    setStartingChatUserId(recipientId);
    try {
      const dm = await communitiesApi.startDm(recipientId);
      const conversationId = dm?.id || dm?.conversation?.id;
      if (!conversationId) throw new Error("Could not open the conversation. Please try again.");
      router.push(`/school-admin/communities?dmId=${encodeURIComponent(conversationId)}`);
    } catch (err) {
      toast.error(extractWebApiError(err));
      setStartingChatUserId(null);
    }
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
        title: prev?.title,
        avatarUrl: prev?.avatarUrl,
        userId,
      }));
      toast.success("New temporary password generated!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow={isTertiary ? "Faculty & Bursar Directory" : "Teaching & Bursar Directory"}
        title={isTertiary ? "Lecturers & Staff" : "Teachers & Bursar Staff"}
        subtitle={
          isTertiary
            ? "Onboard lecturers & finance officers, inspect credentials & assign courses."
            : "Onboard teachers & bursars, inspect credentials, assign classes/subjects & set form teachers."
        }
        actions={
          <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bulk import
          </button>
          <button
            type="button"
            onClick={() => {
              if (staffSeatsFull) {
                const limit = staffBucket?.limit ?? 0;
                const used = staffBucket?.used ?? 0;
                const planLabel = seatUsage?.planName || "Current Plan";
                emitEnforcementEvent({
                  kind: "SEAT_LIMIT",
                  code: "SEAT_LIMIT_REACHED",
                  title: "Plan Seat Limit Reached",
                  message: `Your plan (${planLabel}) allows ${limit.toLocaleString()} staff seat${limit === 1 ? "" : "s"} and all are in use. Remove an inactive staff or ask StudentSpark to upgrade your plan.`,
                  seatKind: "staff",
                  used,
                  limit,
                  left: staffBucket?.left ?? 0,
                  planName: seatUsage?.planName ?? null,
                });
                return;
              }
              resetCreateForm();
              setModalOpen(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs cursor-pointer ${
              staffSeatsFull
                ? "bg-rose-600 hover:bg-rose-500"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            <Plus className="h-4 w-4" />
            {staffSeatsFull ? "Staff Limit Reached" : "Onboard Staff"}
          </button>
          </div>
        }
      />

      <BulkImportTeachersModal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        schoolId={schoolId}
        schoolCode={schoolCode}
        schoolName={dashboard?.school?.name || undefined}
        seatsLeft={seatUsage?.enforced ? (staffBucket?.left ?? null) : null}
        onImported={async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "staff", schoolId] }),
            queryClient.invalidateQueries({ queryKey: seatUsageQueryKey(schoolId) }),
          ]);
        }}
      />

      <SeatUsageBanner schoolId={schoolId} kind="staff" />

      <BulkImportInlineBanner schoolId={schoolId} kind="STAFF" />

      {/* Search & Filter Strip */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-4 shadow-xs text-xs">
        <div className="relative max-w-lg">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, staff ID, qualification, class or subject..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ALL", label: `All (${rawStaffList.length})` },
              { key: "ASSIGNED", label: "Assigned" },
              { key: "UNASSIGNED", label: "Unassigned" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setAssignFilter(f.key)}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                assignFilter === f.key
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {f.label}
            </button>
          ))}

          {departments.map((d: any) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDeptFilter(deptFilter === d.id ? "ALL" : d.id)}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                deptFilter === d.id
                  ? "bg-sky-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {d.code || d.name}
            </button>
          ))}

          {availableEduFilters.map((edu) => (
            <button
              key={edu}
              type="button"
              onClick={() => setEduFilter(eduFilter === edu ? "ALL" : edu)}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                eduFilter === edu
                  ? "bg-emerald-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {edu}
            </button>
          ))}
        </div>
      </div>

      {/* Onboard Teaching or Bursar Staff Modal (1:1 with mobile Provision Staff) */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Provision ${role === "SCHOOL_FINANCE" ? "Bursar / Finance" : terminology.educatorLabel}`}
        subtitle="Create staff credentials, qualifications & initial class/subject allocations"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleOnboard} className="space-y-4 text-xs">
          <ImagePickerField
            label="Profile photo"
            shape="circle"
            file={photoFile}
            onChange={setPhotoFile}
            nameForInitials={fullName}
          />

          {/* 1. Role */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              1. Staff Category & System Role *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRole("TEACHER");
                  setTitle(isTertiary ? "Lecturer" : "Teacher");
                }}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  role === "TEACHER"
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                }`}
              >
                <p className="font-extrabold flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4" />
                  {terminology.educatorLabel}
                </p>
                <p className={`text-[11px] mt-0.5 ${role === "TEACHER" ? "text-indigo-100" : "text-slate-500"}`}>
                  Academics & {terminology.courseLabel}s
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRole("SCHOOL_FINANCE");
                  setTitle("Bursar");
                }}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  role === "SCHOOL_FINANCE"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                }`}
              >
                <p className="font-extrabold flex items-center gap-1.5">
                  <Wallet className="h-4 w-4" />
                  Bursar / Finance
                </p>
                <p className={`text-[11px] mt-0.5 ${role === "SCHOOL_FINANCE" ? "text-emerald-100" : "text-slate-500"}`}>
                  Bursary & Payments
                </p>
              </button>
            </div>
          </div>

          {/* 2. Name & Staff ID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                2. {role === "SCHOOL_FINANCE" ? "Bursar / Officer" : terminology.educatorLabel} Full Name *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isTertiary ? "e.g. Dr. Adeyemi Balogun" : "e.g. Mrs. Ngozi Okafor"}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                Staff / PF ID (Auto-Generated if Blank)
              </label>
              <input
                value={staffIdInput}
                onChange={(e) => setStaffIdInput(e.target.value.toUpperCase())}
                placeholder="Leave blank to auto-generate"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
              />
            </div>
          </div>

          {/* 3. Title / Designation */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              3. {isTertiary ? "Academic Rank / Title" : "Title / Designation"}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(isTertiary ? TERTIARY_TITLE_OPTIONS : K12_TITLE_OPTIONS).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTitle(t)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                    title === t
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Or type custom title..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          {/* 4. Email */}
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-200">
              4. Email Address (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. teacher@gmail.com"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              No email? Leave it blank. They&rsquo;ll sign in with their staff ID and the password
              on their login slip.
            </p>
          </div>

          {/* 5. Faculty & Department */}
          {(isTertiary && academicUnits.length > 0) || departments.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {isTertiary && academicUnits.length > 0 && (
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    5A. Assigned {terminology.unitLabel}
                  </label>
                  <select
                    value={facultyId}
                    onChange={(e) => setFacultyId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="">All {terminology.unitLabel}s</option>
                    {academicUnits.map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.code ? `${u.code} - ` : ""}
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {departments.length > 0 && (
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    Assigned {terminology.departmentLabel}
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="">All {terminology.departmentLabel}s</option>
                    {modalDepartments.map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.code ? `${d.code} - ` : ""}
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : null}

          {/* 6. Education Level */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              6. {isTertiary ? "Highest Academic Degree" : "Education Level"}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(isTertiary ? TERTIARY_DEGREE_OPTIONS : EDUCATION_LEVEL_OPTIONS).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEducationLevel(educationLevel === lvl ? "" : lvl)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                    educationLevel === lvl
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <input
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
              placeholder="Or type degree (e.g. B.Ed, M.Sc, Ph.D)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          {/* 7 & 8. Qualifications & Specialization */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                7. Qualification Details (Optional)
              </label>
              <input
                value={qualificationDetails}
                onChange={(e) => setQualificationDetails(e.target.value)}
                placeholder="e.g. B.Ed English, UNILAG (2019)"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                8. Specialization (Optional)
              </label>
              <input
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g. Mathematics & Physics"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>

          {/* 9 & 10. Phone, Gender, Employment Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">9. Phone</label>
              <input
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+234 803..."
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">10. Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="">Not specified</option>
                {GENDER_OPTIONS.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">Employment Type</label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                {EMPLOYMENT_TYPE_OPTIONS.map((emp) => (
                  <option key={emp} value={emp}>{emp}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 11 & 12. Experience, Date Hired & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">
                11. Years Experience
              </label>
              <input
                type="number"
                min={0}
                value={yearsOfExperience}
                onChange={(e) => setYearsOfExperience(e.target.value)}
                placeholder="e.g. 5"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">12. Date Hired</label>
              <input
                type="date"
                min={getTodayIsoDate()}
                value={dateHired}
                onChange={(e) => setDateHired(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-200">Residential Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>

          {/* Teaching Assignments (for Teacher / Lecturer role) */}
          {role === "TEACHER" && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
              <p className="text-sm font-extrabold">Initial Teaching & Class Allocations</p>
              <StaffAssignmentFields
                allClasses={allClasses}
                allSubjects={allSubjects}
                terminology={terminology}
                isTertiary={isTertiary}
                formClassIds={createFormClassIds}
                onChangeFormClassIds={setCreateFormClassIds}
                handlesAllSubjects={createHandlesAllSubjects}
                onChangeHandlesAllSubjects={setCreateHandlesAllSubjects}
                assignedClassIds={createAssignedClassIds}
                onChangeAssignedClassIds={setCreateAssignedClassIds}
                assignedSubjectIds={createAssignedSubjectIds}
                onChangeAssignedSubjectIds={setCreateAssignedSubjectIds}
                selectedDepartmentId={departmentId}
                quickSubjectName={quickSubjectName}
                onChangeQuickSubjectName={setQuickSubjectName}
                quickSubjectClassId={quickSubjectClassId}
                onChangeQuickSubjectClassId={setQuickSubjectClassId}
                creatingQuickSubject={creatingQuickSubject}
                onQuickCreateSubject={(preset) => handleQuickCreateSubject(preset, "create")}
              />
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[1.6] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Provisioning..." : "Create Staff & Issue Slip"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Assign Classes & Subjects Modal */}
      <ModalDialog
        open={Boolean(assignStaff)}
        onClose={() => setAssignStaff(null)}
        title={`Assign ${terminology.courseLabel}s & ${terminology.levelLabel}s`}
        subtitle={
          assignStaff
            ? `${assignStaff.user?.fullName} (${assignStaff.staffId})`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveQuickAssign} className="space-y-4 text-xs">
          <StaffAssignmentFields
            allClasses={allClasses}
            allSubjects={allSubjects}
            terminology={terminology}
            isTertiary={isTertiary}
            formClassIds={formClassIds}
            onChangeFormClassIds={setFormClassIds}
            handlesAllSubjects={handlesAllSubjects}
            onChangeHandlesAllSubjects={setHandlesAllSubjects}
            assignedClassIds={assignedClassIds}
            onChangeAssignedClassIds={setAssignedClassIds}
            assignedSubjectIds={assignedSubjectIds}
            onChangeAssignedSubjectIds={setAssignedSubjectIds}
            selectedDepartmentId={assignStaff?.departmentId}
            quickSubjectName={quickSubjectName}
            onChangeQuickSubjectName={setQuickSubjectName}
            quickSubjectClassId={quickSubjectClassId}
            onChangeQuickSubjectClassId={setQuickSubjectClassId}
            creatingQuickSubject={creatingQuickSubject}
            onQuickCreateSubject={(preset) => handleQuickCreateSubject(preset, "assign")}
          />
          <button
            type="submit"
            disabled={savingAssignments}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {savingAssignments && <Loader2 className="h-4 w-4 animate-spin" />}
            {savingAssignments ? "Saving..." : "Save Assignments"}
          </button>
        </form>
      </ModalDialog>

      {/* Credential Slip Modal (View Credentials + Reset Password inside) */}
      <MemberCredentialSlipModal
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        slip={slip}
        variant="staff"
        onResetPassword={handleResetPasswordFromSlip}
      />

      {/* Staff Directory Table / Cards */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-6"><DataTableSkeleton rows={5} /></div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={UserCheck}
              title={`No ${terminology.educatorLabel.toLowerCase()}s match your filter`}
              description="Click Onboard Staff to provision teacher or bursar credentials."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="p-3.5">Staff Member</th>
                  <th className="p-3.5">Staff ID</th>
                  <th className="p-3.5">Title & Qualifications</th>
                  <th className="p-3.5">Classes & Subjects</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredStaff.map((st: any) => (
                  <tr key={st.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar avatarUrl={st.user?.avatarUrl} name={st.user?.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {st.title ? `${st.title} ` : ""}
                            {st.user?.fullName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {realEmail(st.user?.email) || st.user?.loginId || st.staffId || displayEmail(null)}
                          </p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Calendar className="h-3 w-3" /> Reg {formatShortDate(st.createdAt || st.user?.createdAt)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono">{st.staffId}</td>
                    <td className="p-3.5 space-y-1">
                      <p className="font-semibold">
                        {st.department?.name || "All Departments"}
                        {st.specialization ? ` · ${st.specialization}` : ""}
                      </p>
                      {st.educationLevel && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 dark:bg-violet-950/40 px-2 py-0.5 text-[10.5px] font-bold text-violet-700 dark:text-violet-300">
                          <GraduationCap className="h-3 w-3" /> {st.educationLevel}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300">
                          <BookOpen className="h-3 w-3" />
                          {st.assignedSubjects?.length ?? 0} {terminology.courseLabel}s
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                          <Layers className="h-3 w-3" />
                          {st.assignedClasses?.length ?? 0} Classes
                          {st.assignedClasses?.length > 0
                            ? ` (${st.assignedClasses.map((c: any) => c.name).slice(0, 3).join(", ")}${
                                st.assignedClasses.length > 3 ? "…" : ""
                              })`
                            : ""}
                        </span>
                        {!isTertiary && st.formClasses?.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 dark:bg-sky-950/40 px-2 py-0.5 text-[10.5px] font-bold text-sky-700 dark:text-sky-300">
                            <ShieldCheck className="h-3 w-3" />
                            Form: {st.formClasses.map((fc: any) => fc.name).join(", ")}
                          </span>
                        )}
                        {!isTertiary && st.handlesAllSubjects && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                            <Sparkles className="h-3 w-3" />
                            All Class Subjects
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAssignModal(st)}
                          className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <GitBranch className="h-3 w-3" />
                          Assign
                        </button>
                        {st.user?.id && st.user.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => handleStartChat(st)}
                            disabled={Boolean(startingChatUserId)}
                            aria-label={`Chat with ${st.user?.fullName || "staff member"}`}
                            title={`Chat with ${st.user?.fullName || "staff member"}`}
                            className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {startingChatUserId === st.user.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <MessageCircle className="h-3 w-3" />
                            )}
                            {startingChatUserId === st.user.id ? "Opening..." : "Chat"}
                          </button>
                        )}
                        {st.user?.id && (
                          <button
                            type="button"
                            onClick={() => handleViewCredentials(st)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            View Credentials
                          </button>
                        )}
                        <Link
                          href={`/school-admin/teachers/${st.id}`}
                          className="rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 inline-flex items-center gap-1"
                        >
                          Manage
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
