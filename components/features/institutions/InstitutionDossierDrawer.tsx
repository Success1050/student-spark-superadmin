"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Award,
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Layers,
  Mail,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { institutionsApi, mediaApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys, useInstitutionDetails } from "@/hooks/useSuperAdminQueries";
import type { CredentialsHandoverPack } from "@/lib/types/super-admin";
import { formatDate, formatNaira, formatRelativeTime } from "@/lib/utils/format";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { ImageEditControls } from "@/components/ui/ImagePickerField";
import { CredentialsHandoverCard } from "./CredentialsHandoverCard";
import { displayEmail } from "@/lib/utils/display-email";

type DossierTab =
  | "TOP_STUDENTS"
  | "STUDENTS"
  | "STAFF"
  | "PARENTS"
  | "ADMINS"
  | "SUBSCRIPTIONS"
  | "AUDIT";

export function InstitutionDossierDrawer({
  schoolId,
  onClose,
  onSelectUser,
}: {
  schoolId: string | null;
  onClose: () => void;
  onSelectUser: (userId: string) => void;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useInstitutionDetails(schoolId);

  const [tab, setTab] = useState<DossierTab>("TOP_STUDENTS");
  const [revealKey, setRevealKey] = useState(false);

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [handoverModalPack, setHandoverModalPack] =
    useState<CredentialsHandoverPack | null>(null);

  const school = data?.school;
  const entitlements = data?.entitlements;
  const counts = data?.counts;

  const isSuspended =
    school &&
    (!school.isActive || school.subscriptionStatus === "SUSPENDED");

  const invalidateInstitution = () => {
    if (schoolId) {
      void queryClient.invalidateQueries({
        queryKey: saKeys.institutionDetail(schoolId),
      });
    }
    void queryClient.invalidateQueries({ queryKey: ["sa", "institutions"] });
    void queryClient.invalidateQueries({ queryKey: saKeys.dashboard("30d") });
  };

  const handleSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId || !suspendReason.trim()) return;
    setActionBusy(true);
    try {
      const res = await institutionsApi.suspend(schoolId, suspendReason.trim());
      toast.success(res.message);
      setSuspendOpen(false);
      setSuspendReason("");
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleReactivate = async () => {
    if (!schoolId) return;
    setActionBusy(true);
    try {
      const res = await institutionsApi.reactivate(
        schoolId,
        "Reactivated from SuperAdmin Console",
      );
      toast.success(res.message);
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleResendCredentials = async (targetUserId?: string) => {
    if (!schoolId) return;
    setActionBusy(true);
    try {
      const res = await institutionsApi.resendCredentials(schoolId, {
        resetPassword: true,
        targetUserId,
      });
      setHandoverModalPack(res.credentialsHandover);
      toast.success(res.message);
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRotateMasterKey = async () => {
    if (!schoolId) return;
    setActionBusy(true);
    try {
      const res = await institutionsApi.regenerateMasterKey(schoolId);
      toast.success(res.message);
      setRevealKey(true);
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    if (!schoolId) return;
    try {
      await mediaApi.updateInstitutionLogo(schoolId, file);
      toast.success("School logo updated");
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleLogoRemove = async () => {
    if (!schoolId) return;
    try {
      await mediaApi.removeInstitutionLogo(schoolId);
      toast.success("School logo removed");
      invalidateInstitution();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleUserPhotoUpload = async (userId: string, file: File) => {
    try {
      await mediaApi.updateUserAvatar(userId, file);
      toast.success("Profile photo updated");
      invalidateInstitution();
      void queryClient.invalidateQueries({ queryKey: saKeys.userDetail(userId) });
      void queryClient.invalidateQueries({ queryKey: ["sa", "users"] });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleUserPhotoRemove = async (userId: string) => {
    try {
      await mediaApi.removeUserAvatar(userId);
      toast.success("Profile photo removed");
      invalidateInstitution();
      void queryClient.invalidateQueries({ queryKey: saKeys.userDetail(userId) });
      void queryClient.invalidateQueries({ queryKey: ["sa", "users"] });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <>
      <SlideOverDrawer
        open={Boolean(schoolId)}
        onClose={onClose}
        title={school ? school.name : "Institution Dossier"}
        subtitle={
          school
            ? `${school.schoolCode} · ${school.institutionType} · Joined ${formatDate(school.createdAt)}`
            : "Loading institution details..."
        }
        widthClass="max-w-4xl"
        headerExtra={
          school && (
            <div className="flex items-center gap-2">
              {isSuspended ? (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleReactivate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Reactivate School
                </button>
              ) : (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => setSuspendOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Suspend School
                </button>
              )}
            </div>
          )
        }
      >
        {isError && !data ? (
            <ErrorState
              title="Couldn't load this institution"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading || !school ? (
          <DataTableSkeleton rows={7} />
        ) : (
          <div className="space-y-5 text-xs">
            {isSuspended && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-rose-700 dark:text-rose-200">
                <strong>INSTITUTION SUSPENDED:</strong>{" "}
                {school.suspensionReason || "Access locked by SuperAdmin."} All
                logins and API requests under this institution are blocked.
              </div>
            )}

            {/* Identity: logo + primary admin photo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                <SchoolLogo logoUrl={school.logoUrl} name={school.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    School logo
                  </p>
                  <p className="truncate font-bold text-slate-900 dark:text-white">
                    {school.name}
                  </p>
                  <div className="mt-1.5">
                    <ImageEditControls
                      hasImage={Boolean(school.logoUrl)}
                      onUpload={handleLogoUpload}
                      onRemove={handleLogoRemove}
                      uploadLabel="Upload logo"
                      changeLabel="Change logo"
                    />
                  </div>
                </div>
              </div>
              {(() => {
                const primaryAdmin =
                  data.adminsAndFinance.find((a) => a.role === "SCHOOL_ADMIN") ||
                  data.adminsAndFinance[0];
                if (!primaryAdmin) {
                  return (
                    <div className="flex items-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-3.5 text-slate-500">
                      No school admin account found for this institution.
                    </div>
                  );
                }
                return (
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <UserAvatar
                      avatarUrl={primaryAdmin.avatarUrl}
                      name={primaryAdmin.fullName}
                      email={primaryAdmin.email}
                      size="lg"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        School admin photo
                      </p>
                      <p className="truncate font-bold text-slate-900 dark:text-white">
                        {primaryAdmin.fullName || primaryAdmin.email}
                      </p>
                      <div className="mt-1.5">
                        <ImageEditControls
                          hasImage={Boolean(primaryAdmin.avatarUrl)}
                          onUpload={(file) =>
                            handleUserPhotoUpload(primaryAdmin.userId, file)
                          }
                          onRemove={() => handleUserPhotoRemove(primaryAdmin.userId)}
                          uploadLabel="Upload photo"
                          changeLabel="Change photo"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Overview Header Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Students
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {counts?.studentsCount ?? 0}
                  <span className="text-[11px] font-normal text-slate-400">
                    /{school.maxSeats}
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Staff / Lecturers
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {counts?.teachersCount ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Departments
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {counts?.departmentsCount ?? 0}
                  <span className="text-[11px] font-normal text-slate-400">
                    {" "}
                    · {counts?.classesCount ?? 0} cls
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  School Rating
                </p>
                <p className="mt-1 text-lg font-bold text-amber-500 tabular-nums">
                  ★ {(school.ratingScore || 0).toFixed(1)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Status
                </p>
                <div className="mt-1.5">
                  <StatusBadge
                    label={isSuspended ? "SUSPENDED" : school.subscriptionStatus}
                  />
                </div>
              </div>
            </div>

            {/* Subscription + Security Credentials Card */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <Layers className="h-4 w-4 text-indigo-500" />
                    Subscription & Active Modules
                  </div>
                  <Link
                    href={`/superadmin/subscriptions?schoolId=${school.id}`}
                    className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Manage Plan →
                  </Link>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Plan: <strong>{entitlements?.tierName || "Free Starter"}</strong>{" "}
                  ({entitlements?.billingCycle || "free"})
                </p>
                <p className="text-slate-500">
                  Expires:{" "}
                  <strong>
                    {entitlements?.subscriptionEnd
                      ? formatDate(entitlements.subscriptionEnd)
                      : "No expiry (Starter/Lifetime)"}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(entitlements?.enabledModules || []).map((mod) => (
                    <span
                      key={mod}
                      className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      {mod.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <KeyRound className="h-4 w-4 text-amber-500" />
                    Access Credentials & Master Key
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleResendCredentials()}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Reset & Handover
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                  <span className="font-mono font-semibold truncate">
                    {revealKey
                      ? school.masterSecretKey || "Not provisioned"
                      : "••••••••••••••••••••"}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRevealKey((v) => !v)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      title="Toggle Master Key visibility"
                    >
                      {revealKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {school.masterSecretKey && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            school.masterSecretKey!,
                          );
                          toast.success("Master secret key copied");
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        title="Copy Key"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleRotateMasterKey}
                      className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" /> Rotate
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Contact: {school.contactEmail || "—"} ·{" "}
                  {school.contactPhone || "No phone"}
                </p>
              </div>
            </div>

            {/* Sub-Tabs Navigation */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
              {[
                {
                  key: "TOP_STUDENTS",
                  label: `Best Students (${data.topStudents.length})`,
                  icon: Award,
                },
                {
                  key: "STUDENTS",
                  label: `All Students (${data.students.length})`,
                  icon: GraduationCap,
                },
                {
                  key: "STAFF",
                  label: `Staff & Lecturers (${data.staff.length})`,
                  icon: Users,
                },
                {
                  key: "PARENTS",
                  label: `Parents & Guardians (${((data as any).parents || []).length})`,
                  icon: Users,
                },
                {
                  key: "ADMINS",
                  label: `Admins & Finance (${data.adminsAndFinance.length})`,
                  icon: ShieldCheck,
                },
                {
                  key: "SUBSCRIPTIONS",
                  label: `Plan History (${data.subscriptionHistory.length})`,
                  icon: Layers,
                },
                {
                  key: "AUDIT",
                  label: `Audit (${data.recentAuditLogs.length})`,
                  icon: KeyRound,
                },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key as DossierTab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                      tab === t.key
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Panels */}
            {(tab === "TOP_STUDENTS" || tab === "STUDENTS") && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Student</th>
                      <th className="px-4 py-2.5">Matric / ID</th>
                      <th className="px-4 py-2.5">Dept / Class</th>
                      <th className="px-4 py-2.5 text-right">Avg Grade</th>
                      <th className="px-4 py-2.5 text-right">XP</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(tab === "TOP_STUDENTS"
                      ? data.topStudents
                      : data.students
                    ).map((st) => (
                      <tr
                        key={st.profileId}
                        onClick={() => onSelectUser(st.userId)}
                        className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <UserAvatar
                              avatarUrl={st.avatarUrl}
                              name={st.fullName}
                              email={st.email}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 dark:text-white">
                                {st.fullName}
                              </p>
                              <p className="truncate text-[11px] text-slate-400">{displayEmail(st.email)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {st.matricOrAdmissionNo}
                        </td>
                        <td className="px-4 py-2.5">
                          {st.department?.name || "—"} ·{" "}
                          {st.schoolClass?.name || st.level || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                          {st.avgScore !== null && st.avgScore !== undefined
                            ? `${st.avgScore}%`
                            : st.cgpa > 0
                              ? `${st.cgpa} CGPA`
                              : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-indigo-600 dark:text-indigo-400 font-semibold">
                          {st.xpPoints}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                          Inspect →
                        </td>
                      </tr>
                    ))}
                    {(tab === "TOP_STUDENTS" ? data.topStudents : data.students)
                      .length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No students found in this institution.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "STAFF" && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Educator / Staff</th>
                      <th className="px-4 py-2.5">Staff ID</th>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5 text-right">Classes / Subj</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.staff.map((st) => (
                      <tr
                        key={st.profileId}
                        onClick={() => onSelectUser(st.userId)}
                        className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <UserAvatar
                              avatarUrl={st.avatarUrl}
                              name={st.fullName}
                              email={st.email}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 dark:text-white">
                                {st.fullName}
                              </p>
                              <p className="truncate text-[11px] text-slate-400">
                                {st.title || "Educator"} · {displayEmail(st.email)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono">{st.staffId}</td>
                        <td className="px-4 py-2.5">
                          {st.department?.name || "General"}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {st.assignedClassesCount} / {st.assignedSubjectsCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                          Inspect →
                        </td>
                      </tr>
                    ))}
                    {data.staff.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No teaching staff onboarded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "PARENTS" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Unique Parents
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {(counts as any)?.parentsCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Circulars Sent
                    </p>
                    <p className="mt-1 text-base font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {(counts as any)?.circularsCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      School Ads
                    </p>
                    <p className="mt-1 text-base font-bold text-amber-600 tabular-nums">
                      {(counts as any)?.schoolAdsCount ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Admission Apps
                    </p>
                    <p className="mt-1 text-base font-bold text-emerald-600 tabular-nums">
                      {(counts as any)?.admissionApplicationsCount ?? 0}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Parent / Guardian</th>
                        <th className="px-4 py-2.5">Relationship</th>
                        <th className="px-4 py-2.5">Linked Child</th>
                        <th className="px-4 py-2.5">Class / Level</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(((data as any).parents || []) as any[]).map((pl) => (
                        <tr
                          key={pl.linkId}
                          onClick={() => onSelectUser(pl.parentId)}
                          className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50"
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-[180px]">
                              <UserAvatar
                                avatarUrl={pl.parentAvatarUrl}
                                name={pl.parentName}
                                email={pl.parentEmail}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900 dark:text-white">
                                  {pl.parentName}
                                </p>
                                <p className="truncate text-[11px] text-slate-400">
                                  {pl.parentEmail}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge label={pl.relationship} tone="indigo" />
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2 min-w-[150px]">
                              <UserAvatar
                                avatarUrl={pl.studentAvatarUrl}
                                name={pl.studentName}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                                  {pl.studentName}
                                </p>
                                <p className="font-mono text-[11px] text-slate-400">
                                  {pl.matricOrAdmissionNo}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            {pl.classOrLevel}
                            {pl.departmentName ? ` · ${pl.departmentName}` : ""}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                            Inspect Parent →
                          </td>
                        </tr>
                      ))}
                      {(((data as any).parents || []) as any[]).length === 0 && (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-8 text-center text-slate-500"
                          >
                            No linked parent/guardian accounts yet for this institution.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === "ADMINS" && (
              <div className="space-y-2.5">
                {data.adminsAndFinance.map((adm) => (
                  <div
                    key={adm.membershipId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <UserAvatar
                        avatarUrl={adm.avatarUrl}
                        name={adm.fullName}
                        email={adm.email}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          onClick={() => onSelectUser(adm.userId)}
                          className="cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900 dark:text-white break-all">
                              {adm.fullName || adm.email}
                            </p>
                            <StatusBadge label={adm.role} />
                            <StatusBadge label={adm.status} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 break-all">
                            {adm.email} · ID:{" "}
                            <span className="font-mono">{adm.loginId || "—"}</span> ·
                            Last login: {formatRelativeTime(adm.lastLoginAt)}
                          </p>
                        </div>
                        <div className="mt-2">
                          <ImageEditControls
                            hasImage={Boolean(adm.avatarUrl)}
                            onUpload={(file) => handleUserPhotoUpload(adm.userId, file)}
                            onRemove={() => handleUserPhotoRemove(adm.userId)}
                            uploadLabel="Upload photo"
                            changeLabel="Change photo"
                            compact
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleResendCredentials(adm.userId)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset & Send Credentials
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === "SUBSCRIPTIONS" && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
                {data.subscriptionHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={h.action} />
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {h.newTier?.name || "Tier Updated"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {h.notes || "—"} · {formatDate(h.createdAt)}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-emerald-600">
                      {h.amountPaidNaira > 0
                        ? formatNaira(h.amountPaidNaira)
                        : "Free / Admin"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {tab === "AUDIT" && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800">
                {data.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        avatarUrl={log.user?.avatarUrl}
                        name={log.user?.fullName || log.actorName}
                        email={log.user?.email || log.actorEmail || log.actorRole || "System"}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">
                          {log.action}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {log.actorName || log.actorEmail || log.actorRole || "System"} ·{" "}
                          {log.entityType}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SlideOverDrawer>

      {/* Suspend Reason Modal */}
      <ModalDialog
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title={`Suspend ${school?.name || "Institution"}`}
        subtitle="Suspending immediately blocks login and all API access for every student, teacher, bursar, and administrator under this school."
      >
        <form onSubmit={handleSuspend} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Suspension Reason (shown to school users) *
            </label>
            <textarea
              required
              rows={3}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="e.g. Overdue subscription invoice or policy compliance review..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm focus:border-rose-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuspendOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionBusy}
              className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              {actionBusy ? "Suspending..." : "Confirm Suspension"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Resent Credentials Handover Modal */}
      <ModalDialog
        open={Boolean(handoverModalPack)}
        onClose={() => setHandoverModalPack(null)}
        title={`Updated Credentials · ${handoverModalPack?.schoolName || ""}`}
        subtitle="Fresh password provisioned and dispatched via email."
        maxWidthClass="max-w-xl"
      >
        {handoverModalPack && (
          <CredentialsHandoverCard
            pack={handoverModalPack}
            onDone={() => setHandoverModalPack(null)}
          />
        )}
      </ModalDialog>
    </>
  );
}
