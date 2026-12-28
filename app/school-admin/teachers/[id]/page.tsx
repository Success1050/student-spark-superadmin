"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { ImageEditControls } from "@/components/ui/ImagePickerField";
import {
  MemberCredentialSlipData,
  MemberCredentialSlipModal,
} from "@/components/school-admin/MemberCredentialSlipModal";
import { StaffAssignmentFields } from "@/components/school-admin/StaffAssignmentFields";
import { getTodayIsoDate } from "@/lib/utils/format";
import {
  EDUCATION_LEVEL_OPTIONS,
  EMPLOYMENT_TYPE_OPTIONS,
  formatShortDate,
  GENDER_OPTIONS,
  TERTIARY_DEGREE_OPTIONS,
} from "@/lib/utils/staff-constants";
import { STATIC_STALE_MS } from "@/lib/constants/query";
import { realEmail } from "@/lib/utils/display-email";

export default function SchoolAdminTeacherDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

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

  const { data: detail, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "staff-detail", schoolId, id],
    queryFn: () => schoolAdminPortalApi.staffDetails(schoolId, id),
    enabled: Boolean(schoolId && id),
  });

  const { data: hierarchy, refetch: refetchHierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const staff = detail?.staff || detail;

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

  // Profile fields state (mirrors mobile teacherDetails.tsx)
  const [fullName, setFullName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [gender, setGender] = useState("");
  const [address, setAddress] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [qualificationDetails, setQualificationDetails] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [dateHired, setDateHired] = useState("");

  // Assignments state
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [selectedFormClassIds, setSelectedFormClassIds] = useState<string[]>([]);

  // Quick-add subject
  const [quickSubjectName, setQuickSubjectName] = useState("");
  const [quickSubjectClassId, setQuickSubjectClassId] = useState("");
  const [creatingQuickSubject, setCreatingQuickSubject] = useState(false);

  const [saving, setSaving] = useState(false);
  const [slip, setSlip] = useState<MemberCredentialSlipData | null>(null);

  useEffect(() => {
    if (!staff) return;
    setFullName(staff.user?.fullName || "");
    setTitle(staff.title || "");
    setEmail(realEmail(staff.user?.email));
    setPhoneNumber(staff.phoneNumber || "");
    setGender(staff.gender || "");
    setAddress(staff.address || "");
    setDepartmentId(staff.departmentId || staff.department?.id || "");
    setEducationLevel(staff.educationLevel || "");
    setQualificationDetails(staff.qualificationDetails || "");
    setSpecialization(staff.specialization || "");
    setEmploymentType(staff.employmentType || "Full-Time");
    setYearsOfExperience(
      staff.yearsOfExperience !== null && staff.yearsOfExperience !== undefined
        ? String(staff.yearsOfExperience)
        : "",
    );
    setDateHired(staff.dateHired ? String(staff.dateHired).slice(0, 10) : "");
    setSelectedSubjectIds((staff.assignedSubjects || []).map((s: any) => s.id));
    setSelectedFormClassIds((staff.formClasses || []).map((c: any) => c.id));
  }, [staff]);

  const allSubjects = useMemo(() => hierarchy?.allSubjects || [], [hierarchy]);
  const allClasses = useMemo(() => hierarchy?.allClasses || [], [hierarchy]);

  // Teachers set up with the old "teaches every subject" switch: tick every subject of their
  // classes (once per load), so saving keeps them on all those subjects.
  const prefilledStaffRef = useRef<unknown>(null);
  useEffect(() => {
    if (!staff || isTertiary || !staff.handlesAllSubjects || allSubjects.length === 0) return;
    if (prefilledStaffRef.current === staff) return;
    prefilledStaffRef.current = staff;
    const fullClassIds: string[] = (staff.assignedClasses || []).map((c: { id: string }) => c.id);
    const extra: string[] = allSubjects
      .filter((s: { classId: string }) => fullClassIds.includes(s.classId))
      .map((s: { id: string }) => s.id);
    // Only adds ticks once per loaded profile (guarded above), so it can't loop.
    setSelectedSubjectIds((prev) => Array.from(new Set([...prev, ...extra])));
  }, [staff, allSubjects, isTertiary]);
  const departments = useMemo(
    () => [
      ...(hierarchy?.academicUnits || []).flatMap((u: any) => u.departments || []),
      ...(hierarchy?.unassignedDepartments || []),
    ],
    [hierarchy],
  );

  useEffect(() => {
    if (!quickSubjectClassId && allClasses.length > 0) {
      setQuickSubjectClassId(allClasses[0].id);
    }
  }, [allClasses, quickSubjectClassId]);

  const staffUserId: string | undefined = staff?.user?.id || staff?.userId;
  const staffAvatarUrl: string | null = staff?.user?.avatarUrl || staff?.avatarUrl || null;
  const membershipStatus: string = staff?.membership?.status || "ACTIVE";

  const handleSave = async () => {
    if (!schoolId || !id || saving) return;
    if (!fullName.trim()) {
      toast.error("Full name cannot be empty.");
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
      toast.error("Years of experience must be 0 or higher.");
      return;
    }

    const savedDateHired = staff?.dateHired ? String(staff.dateHired).slice(0, 10) : "";
    const todayIso = getTodayIsoDate();
    if (dateHired && dateHired < todayIso && dateHired !== savedDateHired) {
      toast.error("Date hired cannot be in the past.");
      return;
    }

    setSaving(true);
    try {
      await schoolAdminPortalApi.updateStaff(schoolId, id, {
        fullName: fullName.trim(),
        title: title.trim() || undefined,
        email: email.trim() || undefined,
        departmentId: departmentId || null,
        educationLevel: educationLevel.trim() || undefined,
        qualificationDetails: qualificationDetails.trim() || undefined,
        specialization: specialization.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        gender: gender.trim() || undefined,
        address: address.trim() || undefined,
        employmentType: employmentType.trim() || undefined,
        yearsOfExperience: parsedYears,
        dateHired: dateHired || null,
      });
      await schoolAdminPortalApi.assignStaffCourses(schoolId, id, {
        // Classes and "teaches every subject" follow from the subjects on the server.
        subjectIds: selectedSubjectIds,
        formClassIds: selectedFormClassIds,
      });
      toast.success("Staff profile, classes & subject allocations saved!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCreateSubject = async (presetName?: string) => {
    const targetName = (presetName || quickSubjectName).trim();
    const targetClassId =
      quickSubjectClassId || allClasses[0]?.id || "";
    if (!targetName) {
      toast.error(`Please enter or click a ${terminology.courseLabel.toLowerCase()} name.`);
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
        departmentId: clsObj?.departmentId || departmentId || undefined,
      });
      await refetchHierarchy();
      const createdSubId = res?.subject?.id || res?.id;
      if (createdSubId) {
        setSelectedSubjectIds((prev) =>
          prev.includes(createdSubId) ? prev : [...prev, createdSubId],
        );
        setQuickSubjectName("");
        toast.success(`Added ${targetName}! Remember to save changes.`);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCreatingQuickSubject(false);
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
        title: prev?.title,
        avatarUrl: prev?.avatarUrl,
        userId: uid,
      }));
      toast.success("New temporary password generated!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  if (isLoading) return <DataTableSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin/staff"
        backLabel="Back to Staff Directory"
        eyebrow={`${terminology.educatorLabel} Dossier & Course Allocation`}
        title={
          staff
            ? `${staff.title ? `${staff.title} ` : ""}${staff.user?.fullName || "Staff Profile"}`
            : "Staff Profile"
        }
        subtitle={`${staff?.title || terminology.educatorLabel} · Staff ID ${staff?.staffId || ""}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {staffUserId && (
              <button
                type="button"
                onClick={() =>
                  setSlip({
                    userId: staffUserId,
                    fullName: staff?.user?.fullName,
                    schoolCode,
                    staffId: staff?.staffId,
                    loginId: staff?.user?.loginId || staff?.staffId,
                    email: staff?.user?.email,
                    title: staff?.title,
                    initialPassword: "",
                    avatarUrl: staffAvatarUrl,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                View Credentials
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving..." : "Save Profile & Assignments"}
            </button>
          </div>
        }
      />

      {staff && (
        <>
          {/* Identity Banner + Photo Editor + Form Teacher & Assigned Classes Summary */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <UserAvatar avatarUrl={staffAvatarUrl} name={staff.user?.fullName} size="lg" />
                <div className="min-w-0 space-y-1.5 text-xs">
                  <h2 className="text-base font-extrabold truncate">
                    {staff.title ? `${staff.title} ` : ""}
                    {staff.user?.fullName}
                  </h2>
                  <p className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                    Staff ID: {staff.staffId}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge
                      status={membershipStatus.replace(/_/g, " ")}
                      variant={
                        membershipStatus === "ACTIVE"
                          ? "emerald"
                          : membershipStatus === "PENDING_FIRST_LOGIN"
                            ? "amber"
                            : "rose"
                      }
                    />
                    {staff.educationLevel && (
                      <StatusBadge status={staff.educationLevel} variant="indigo" />
                    )}
                    {staff.employmentType && (
                      <StatusBadge status={staff.employmentType} variant="neutral" />
                    )}
                    {!isTertiary && staff.handlesAllSubjects && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-950/60 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        <Sparkles className="h-3 w-3" /> All Class Subjects
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {staffUserId && schoolId && (
                <ImageEditControls
                  hasImage={Boolean(staffAvatarUrl)}
                  changeLabel="Change Photo"
                  uploadLabel="Upload Photo"
                  onUpload={async (file) => {
                    await schoolAdminPortalApi.uploadMemberAvatar(schoolId, staffUserId, file);
                    toast.success("Staff photo updated!");
                    await refetch();
                  }}
                  onRemove={async () => {
                    await schoolAdminPortalApi.removeMemberAvatar(schoolId, staffUserId);
                    toast.success("Staff photo removed.");
                    await refetch();
                  }}
                />
              )}
            </div>

            {/* Explicitly show BOTH Assigned Classes AND Form Teacher Role (requested by user) */}
            {!isTertiary && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                    (staff.assignedClasses?.length || 0) > 0
                      ? "border-indigo-200 bg-indigo-50/70 dark:border-indigo-800/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500"
                  }`}
                >
                  <Layers className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <p className="font-extrabold">Assigned Classes (Teaches In)</p>
                    {(staff.assignedClasses?.length || 0) > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {staff.assignedClasses.map((cls: any) => (
                          <Link
                            key={cls.id}
                            href={`/school-admin/classes/${cls.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 px-2.5 py-0.5 font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            {cls.name}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-0.5">No classes assigned yet. Select classes below.</p>
                    )}
                  </div>
                </div>

                <div
                  className={`flex items-start gap-2.5 rounded-xl border p-3 ${
                    (staff.formClasses?.length || 0) > 0
                      ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500"
                  }`}
                >
                  {(staff.formClasses?.length || 0) > 0 ? (
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Shield className="h-4 w-4 shrink-0 mt-0.5 text-slate-400" />
                  )}
                  <div>
                    <p className="font-extrabold">Form Teacher Role (Daily Roll Call)</p>
                    {(staff.formClasses?.length || 0) > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {staff.formClasses.map((fc: any) => (
                          <Link
                            key={fc.id}
                            href={`/school-admin/classes/${fc.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                          >
                            {fc.name}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-0.5">Not assigned as Form Teacher to any class yet.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4 KPI Cards (matching mobile: Assigned Classes, Subjects, Students, Roll Calls) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              title="Assigned Classes"
              value={staff.metrics?.assignedClassesCount ?? staff.assignedClasses?.length ?? 0}
              icon={Layers}
              accent="indigo"
            />
            <KpiCard
              title={`Assigned ${terminology.courseLabel}s`}
              value={staff.metrics?.assignedSubjectsCount ?? staff.assignedSubjects?.length ?? 0}
              icon={BookOpen}
              accent="emerald"
            />
            <KpiCard
              title="Students Reached"
              value={staff.metrics?.totalStudentsReached ?? 0}
              icon={Users}
              accent="amber"
            />
            <KpiCard
              title="Roll Calls Taken"
              value={staff.metrics?.attendanceSessionsCount ?? 0}
              icon={ClipboardCheck}
              accent="cyan"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
            {/* Left Column: Full Profile, Qualifications & Personal/Employment Details */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs space-y-4">
                <h2 className="text-sm font-extrabold flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-indigo-600" />
                  Personal, Contact & Department Info
                </h2>
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300">Full Name *</label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300">Title / Rank</label>
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300">{terminology.departmentLabel}</label>
                      <select
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      >
                        <option value="">All / Unassigned</option>
                        {departments.map((d: any) => (
                          <option key={d.id} value={d.id}>
                            {d.code ? `${d.code} - ` : ""}
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Mail className="h-3 w-3" /> Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Phone className="h-3 w-3" /> Phone Number
                      </label>
                      <input
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+234..."
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300">Gender</label>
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
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> Date Hired
                      </label>
                      <input
                        type="date"
                        min={
                          staff?.dateHired && String(staff.dateHired).slice(0, 10) < getTodayIsoDate()
                            ? undefined
                            : getTodayIsoDate()
                        }
                        value={dateHired}
                        onChange={(e) => setDateHired(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> Residential Address
                    </label>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Not provided"
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                </div>
              </div>

              {/* Qualifications & Employment */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs space-y-4">
                <h2 className="text-sm font-extrabold flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-indigo-600" />
                  Education, Qualifications & Employment
                </h2>
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300">
                      {isTertiary ? "Highest Academic Degree" : "Education Level"}
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 mb-1.5">
                      {(isTertiary ? TERTIARY_DEGREE_OPTIONS : EDUCATION_LEVEL_OPTIONS).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setEducationLevel(educationLevel === lvl ? "" : lvl)}
                          className={`rounded-lg px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                            educationLevel === lvl
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <input
                      value={educationLevel}
                      onChange={(e) => setEducationLevel(e.target.value)}
                      placeholder="Or custom degree (e.g. B.Ed, M.Sc, Ph.D)"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300">
                      Degree / Qualification Details
                    </label>
                    <input
                      value={qualificationDetails}
                      onChange={(e) => setQualificationDetails(e.target.value)}
                      placeholder="e.g. B.Sc Physics, UNILAG (2018)"
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300">
                      Subject / Research Specialization
                    </label>
                    <input
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Briefcase className="h-3 w-3" /> Employment Type
                      </label>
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
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300">
                        Years Experience
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={yearsOfExperience}
                        onChange={(e) => setYearsOfExperience(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1 pt-1">
                    <Building2 className="h-3 w-3" /> Registered on portal: {formatShortDate(staff.createdAt || staff.user?.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Full Class, Form Teacher & Subject Allocations + History */}
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold">
                    Class, Form Teacher & {terminology.courseLabel} Allocation
                  </h2>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {saving ? "Saving..." : "Apply Changes"}
                  </button>
                </div>

                <StaffAssignmentFields
                  allClasses={allClasses}
                  allSubjects={allSubjects}
                  terminology={terminology}
                  isTertiary={isTertiary}
                  formClassIds={selectedFormClassIds}
                  onChangeFormClassIds={setSelectedFormClassIds}
                  assignedSubjectIds={selectedSubjectIds}
                  onChangeAssignedSubjectIds={setSelectedSubjectIds}
                  selectedDepartmentId={departmentId}
                  quickSubjectName={quickSubjectName}
                  onChangeQuickSubjectName={setQuickSubjectName}
                  quickSubjectClassId={quickSubjectClassId}
                  onChangeQuickSubjectClassId={setQuickSubjectClassId}
                  creatingQuickSubject={creatingQuickSubject}
                  onQuickCreateSubject={handleQuickCreateSubject}
                />
              </div>

              {/* Assignment History */}
              {(staff.classHistory?.length || 0) > 0 && (
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-5 shadow-xs space-y-3">
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    <Clock className="h-4 w-4 text-indigo-600" />
                    {isTertiary ? `${terminology.courseLabel} Assignment History` : "Class Assignment History"}
                  </h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {staff.classHistory.map((h: any) => {
                      const deptCode = h.schoolClass?.department?.code;
                      const roleDisplay = isTertiary
                        ? !h.roleLabel || /class teacher|subject teacher|form teacher/i.test(h.roleLabel)
                          ? "Course Lecturer"
                          : h.roleLabel
                        : h.roleLabel;
                      return (
                        <div key={h.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-bold">
                              {deptCode ? `${deptCode} • ` : ""}
                              {h.schoolClass?.name || terminology.levelLabel}
                              {roleDisplay ? ` • ${roleDisplay}` : ""}
                            </p>
                            {h.subjectSummary && (
                              <p className="text-[11px] text-slate-500">{h.subjectSummary}</p>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            Assigned {formatShortDate(h.assignedAt)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Credential Slip Modal (View Credentials + Reset inside) */}
      <MemberCredentialSlipModal
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        slip={slip}
        variant="staff"
        onResetPassword={handleResetPasswordFromSlip}
      />
    </div>
  );
}
