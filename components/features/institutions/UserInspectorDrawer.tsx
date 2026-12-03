"use client";

import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Award,
  BookOpen,
  Check,
  Copy,
  Gift,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import { institutionsApi, mediaApi, subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import {
  saKeys,
  useIndependentFeatureCatalog,
  useUserFullDetails,
} from "@/hooks/useSuperAdminQueries";
import {
  formatDate,
  formatDateTime,
  formatNairaFromKobo,
  formatRelativeTime,
} from "@/lib/utils/format";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { promptDialog } from "@/lib/utils/confirm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { ImageEditControls } from "@/components/ui/ImagePickerField";

export function UserInspectorDrawer({
  userId,
  onClose,
}: {
  userId: string | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useUserFullDetails(userId);
  const { data: indCatalogData } = useIndependentFeatureCatalog();
  const [mutating, setMutating] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [selectedIndPlan, setSelectedIndPlan] = useState("free");
  const [customFreeFeatures, setCustomFreeFeatures] = useState<string[]>([]);

  const user = data?.user;
  const metrics = data?.metrics;
  const indEntitlements = data?.independentEntitlements;
  const indFeatures = indCatalogData?.features || [];

  const membershipStatus =
    user?.memberships?.[0]?.status || "ACTIVE";
  const isAccountSuspended = Boolean(
    user?.isSuspended || (user?.schoolId && membershipStatus === "SUSPENDED"),
  );

  useEffect(() => {
    if (user) {
      setSelectedIndPlan(user.plan || "free");
      setCustomFreeFeatures(user.customFreeFeatures || []);
    }
  }, [user]);

  const invalidateUserQueries = () => {
    if (userId) {
      void queryClient.invalidateQueries({ queryKey: saKeys.userDetail(userId) });
    }
    void queryClient.invalidateQueries({ queryKey: ["sa", "users"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
  };

  const invalidateAfterPhotoChange = () => {
    invalidateUserQueries();
    // Admin / staff photos also surface on institution dossiers.
    void queryClient.invalidateQueries({ queryKey: ["sa", "institution"] });
  };

  const handlePhotoUpload = async (file: File) => {
    if (!userId) return;
    try {
      await mediaApi.updateUserAvatar(userId, file);
      toast.success("Profile photo updated");
      invalidateAfterPhotoChange();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handlePhotoRemove = async () => {
    if (!userId) return;
    try {
      await mediaApi.removeUserAvatar(userId);
      toast.success("Profile photo removed");
      invalidateAfterPhotoChange();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleToggleSuspension = async () => {
    if (!userId || !user) return;
    if (isAccountSuspended) {
      setMutating(true);
      try {
        const res = await institutionsApi.reactivateUser(
          userId,
          "Reactivated from SuperAdmin User Inspector",
        );
        toast.success(res.message || "User account reactivated.");
        invalidateUserQueries();
      } catch (err) {
        toast.error(extractApiError(err));
      } finally {
        setMutating(false);
      }
      return;
    }

    const reasonInput = await promptDialog({
      title: "Suspend User Account",
      message: `Suspend "${user.fullName || user.email}"? Enter suspension reason shown on login/app:`,
      defaultValue: "Suspended by StudentSpark Administration.",
      placeholder: "Enter suspension reason...",
      confirmLabel: "Suspend Account",
      variant: "danger",
    });
    if (reasonInput === null) return;

    setMutating(true);
    try {
      const res = await institutionsApi.suspendUser(
        userId,
        reasonInput.trim() || "Suspended by StudentSpark Administration.",
      );
      toast.success(res.message || "User account suspended and sessions revoked.");
      invalidateUserQueries();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setMutating(false);
    }
  };

  const handleAssignIndependentPlan = async () => {
    if (!userId) return;
    setMutating(true);
    try {
      const res = await subscriptionsApi.assignIndependent({
        planCode: selectedIndPlan,
        userIds: [userId],
        billingCycle: selectedIndPlan === "free" ? undefined : "monthly",
        notes: "Updated from SuperAdmin User Inspector",
      });
      toast.success(res.message || `Assigned ${selectedIndPlan} plan.`);
      invalidateUserQueries();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setMutating(false);
    }
  };

  const handleSaveCustomFeatures = async () => {
    if (!userId) return;
    setMutating(true);
    try {
      const res = await subscriptionsApi.setIndependentCustomFeatures(userId, {
        features: customFreeFeatures,
        notes: "Updated custom free features from SuperAdmin User Inspector",
      });
      toast.success(res.message || "Custom free features updated.");
      invalidateUserQueries();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setMutating(false);
    }
  };

  const handleResetPassword = async () => {
    if (!userId) return;
    setMutating(true);
    try {
      const res = await institutionsApi.updateUserStatus(userId, {
        resetPassword: true,
      });
      setTempPassword(res.temporaryPassword || null);
      toast.success("Temporary password generated for user.");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setMutating(false);
    }
  };

  return (
    <SlideOverDrawer
      open={Boolean(userId)}
      onClose={() => {
        setTempPassword(null);
        onClose();
      }}
      title={user ? user.fullName || user.email : "User Dossier"}
      subtitle={
        user
          ? `${user.role} · ${user.school?.name || "Independent Scholar"} · Joined ${formatDate(user.createdAt)}`
          : "Loading complete user profile..."
      }
      widthClass="max-w-2xl"
    >
      {isError && !data ? (
            <ErrorState
              title="Couldn't load this user"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading || !user ? (
        <DataTableSkeleton rows={6} />
      ) : (
        <div className="space-y-5 text-xs">
          {/* Top Identity & Actions Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <UserAvatar
                  avatarUrl={user.avatarUrl}
                  name={user.fullName}
                  email={user.email}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {user.fullName || "Unnamed User"}
                    </h3>
                    <StatusBadge label={user.role} />
                    {isAccountSuspended ? (
                      <StatusBadge label="SUSPENDED" tone="rose" />
                    ) : user.schoolId ? (
                      <StatusBadge label={membershipStatus} tone="emerald" />
                    ) : (
                      <StatusBadge label="ACTIVE" tone="emerald" />
                    )}
                  </div>
                  <p className="mt-0.5 text-slate-500 break-all">{user.email}</p>
                  <p className="text-[11px] text-slate-400">
                    ID:{" "}
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {user.studentProfile?.matricOrAdmissionNo ||
                        user.teacherProfile?.staffId ||
                        user.loginId ||
                        user.id.slice(0, 8)}
                    </span>{" "}
                    · Last active: {formatRelativeTime(user.lastLoginAt)}
                  </p>
                  <div className="mt-2">
                    <ImageEditControls
                      hasImage={Boolean(user.avatarUrl)}
                      onUpload={handlePhotoUpload}
                      onRemove={handlePhotoRemove}
                      uploadLabel="Upload photo"
                      changeLabel="Change photo"
                    />
                  </div>
                </div>
              </div>

              {user.role !== "SUPER_ADMIN" && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={handleResetPassword}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Password
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={handleToggleSuspension}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold text-white cursor-pointer ${
                      isAccountSuspended
                        ? "bg-emerald-600 hover:bg-emerald-500"
                        : "bg-rose-600 hover:bg-rose-500"
                    }`}
                  >
                    {isAccountSuspended ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" /> Reactivate Account
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5" /> Suspend Account
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {isAccountSuspended && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Account Suspended — Login &amp; App Access Blocked
                </p>
                <p className="text-[11px]">
                  Reason: {user.suspensionReason || "Suspended by SuperAdmin"}
                  {user.suspendedAt ? ` · Suspended ${formatDateTime(user.suspendedAt)}` : ""}
                </p>
              </div>
            )}

            {tempPassword && (
              <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-amber-800 dark:text-amber-200">
                <span>
                  New Temporary Password:{" "}
                  <strong className="font-mono text-sm">{tempPassword}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(tempPassword);
                    toast.success("Password copied");
                  }}
                  className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
            )}
          </div>

          {/* Academic & Engagement Telemetry */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Avg Grade
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics?.avgGradeScore !== null && metrics?.avgGradeScore !== undefined
                  ? `${metrics.avgGradeScore}%`
                  : "—"}
              </p>
              <p className="text-[10px] text-slate-500">
                {metrics?.gradesCount ?? 0} graded items
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Attendance Rate
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics?.attendanceRate !== null &&
                metrics?.attendanceRate !== undefined
                  ? `${metrics.attendanceRate}%`
                  : "—"}
              </p>
              <p className="text-[10px] text-slate-500">
                {metrics?.attendanceTotal ?? 0} roll calls
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                XP & Streak
              </p>
              <p className="mt-1 text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {(user.xpPoints || 0).toLocaleString()} XP
              </p>
              <p className="text-[10px] text-slate-500">
                {user.streak || 0}d streak · CBT {metrics?.cbtSubmissionsCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Wallet Balance
              </p>
              <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatNairaFromKobo(user.wallet?.availableBalanceKobo)}
              </p>
              <p className="text-[10px] text-slate-500">
                {metrics?.referralsCount ?? 0} referrals · Withdrawn{" "}
                {formatNairaFromKobo(user.wallet?.totalWithdrawnKobo)}
              </p>
            </div>
          </div>

          {/* Institutional Placement */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <UserIcon className="h-4 w-4 text-indigo-500" />
              <span>Profile & Institutional Placement</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-400 shrink-0">Institution:</span>
                {user.school ? (
                  <>
                    <SchoolLogo
                      logoUrl={user.school.logoUrl}
                      name={user.school.name}
                      size="xs"
                    />
                    <strong className="truncate">{user.school.name}</strong>
                  </>
                ) : (
                  <strong>Independent Learner</strong>
                )}
              </div>
              <div>
                <span className="text-slate-400">Personal Plan:</span>{" "}
                <strong className="uppercase">{user.plan}</strong>
              </div>
              {user.studentProfile && (
                <>
                  <div>
                    <span className="text-slate-400">Department:</span>{" "}
                    <strong>
                      {user.studentProfile.department?.name || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Class / Level:</span>{" "}
                    <strong>
                      {user.studentProfile.schoolClass?.name ||
                        user.studentProfile.level ||
                        "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">CGPA:</span>{" "}
                    <strong>{user.studentProfile.cgpa}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Academic Status:</span>{" "}
                    <strong>{user.studentProfile.academicStatus}</strong>
                  </div>
                </>
              )}
              {user.teacherProfile && (
                <>
                  <div>
                    <span className="text-slate-400">Title / Dept:</span>{" "}
                    <strong>
                      {user.teacherProfile.title || "Educator"} ·{" "}
                      {user.teacherProfile.department?.name || "General"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Assigned:</span>{" "}
                    <strong>
                      {user.teacherProfile.assignedClasses?.length || 0} classes ·{" "}
                      {user.teacherProfile.assignedSubjects?.length || 0} subjects
                    </strong>
                  </div>
                </>
              )}
              <div>
                <span className="text-slate-400">Study Assets:</span>{" "}
                <strong>
                  {metrics?.notesCount ?? 0} notes · {metrics?.quizzesCount ?? 0}{" "}
                  quizzes · {metrics?.communitiesCount ?? 0} communities
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Referral Code:</span>{" "}
                <strong className="font-mono">{user.referralCode}</strong>
              </div>
            </div>

            {/* Linked Children (When User is a Parent / Guardian) */}
            {Array.isArray((user as any).parentLinks) &&
              (user as any).parentLinks.length > 0 && (
                <div className="mt-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2">
                  <p className="font-bold text-indigo-700 dark:text-indigo-300">
                    Linked Children ({(user as any).parentLinks.length})
                  </p>
                  <div className="space-y-1.5">
                    {(user as any).parentLinks.map((pl: any) => (
                      <div
                        key={pl.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 px-3 py-2 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            avatarUrl={pl.student?.avatarUrl}
                            name={pl.student?.fullName}
                            email={pl.student?.email}
                            size="sm"
                          />
                          <div className="min-w-0">
                          <p className="truncate font-bold text-slate-900 dark:text-white">
                            {pl.student?.fullName || pl.student?.email}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {pl.school?.name || "Institution"} ·{" "}
                            {pl.student?.studentProfile?.schoolClass?.name ||
                              pl.student?.studentProfile?.level ||
                              "—"}{" "}
                            · ID:{" "}
                            {pl.student?.studentProfile?.matricOrAdmissionNo ||
                              "—"}
                          </p>
                          </div>
                        </div>
                        <StatusBadge
                          label={pl.relationship || "Parent / Guardian"}
                          tone="indigo"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Linked Parents / Guardians (When User is a Student) */}
            {((Array.isArray((user as any).childLinks) &&
              (user as any).childLinks.length > 0) ||
              (user.studentProfile as any)?.guardianName) && (
              <div className="mt-3 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1.5">
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  Parent / Guardian Contacts
                </p>
                {(user.studentProfile as any)?.guardianName && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Roster Guardian:{" "}
                    <strong>{(user.studentProfile as any).guardianName}</strong>{" "}
                    ({(user.studentProfile as any).guardianRelationship || "Guardian"})
                    {" · "}
                    {(user.studentProfile as any).guardianEmail || "No email"}{" "}
                    {" · "}
                    {(user.studentProfile as any).guardianPhone || "No phone"}
                  </p>
                )}
                {Array.isArray((user as any).childLinks) &&
                  (user as any).childLinks.map((cl: any) => (
                    <p
                      key={cl.id}
                      className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-200"
                    >
                      <UserAvatar
                        avatarUrl={cl.parent?.avatarUrl}
                        name={cl.parent?.fullName}
                        email={cl.parent?.email}
                        size="xs"
                      />
                      Linked Portal Account:{" "}
                      <strong>
                        {cl.parent?.fullName || cl.parent?.email}
                      </strong>{" "}
                      ({cl.parent?.email}) · {cl.relationship}
                    </p>
                  ))}
              </div>
            )}
          </div>

          {/* Independent Subscription & Custom Free Features */}
          {!user.schoolId && user.role !== "SUPER_ADMIN" && (
            <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <SlidersHorizontal className="h-4 w-4 text-indigo-500" />
                  <span>Independent Plan &amp; Custom Free Features</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge
                    label={indEntitlements?.planName || (user.plan || "free").toUpperCase()}
                    tone="indigo"
                  />
                  <StatusBadge
                    label={
                      indEntitlements?.billingEnforced
                        ? "BILLING ENFORCED"
                        : "FREE LAUNCH MODE"
                    }
                    tone={indEntitlements?.billingEnforced ? "amber" : "emerald"}
                  />
                </div>
              </div>

              {indEntitlements && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                  {[
                    { label: "Notes/day", val: indEntitlements.dailyLimits.noteUpload },
                    { label: "Plans/day", val: indEntitlements.dailyLimits.studyPlan },
                    { label: "Quizzes/day", val: indEntitlements.dailyLimits.quizGenerate },
                    { label: "PQ/day", val: indEntitlements.dailyLimits.pqGenerate },
                    { label: "AI Tutor/day", val: indEntitlements.dailyLimits.aiTutor },
                  ].map((q) => (
                    <div
                      key={q.label}
                      className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <p className="text-[10px] text-slate-400">{q.label}</p>
                      <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {q.val === -1 ? "Unlimited" : q.val}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick Plan Assignment */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300">
                  Assign Tier:
                </label>
                <select
                  value={selectedIndPlan}
                  onChange={(e) => setSelectedIndPlan(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold"
                >
                  <option value="free">Free Starter (₦0)</option>
                  <option value="premium">Premium Scholar</option>
                  <option value="pro">Unlimited Pro</option>
                </select>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={handleAssignIndependentPlan}
                  className="rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                >
                  Apply Plan
                </button>
              </div>

              {/* Toggleable Custom Free Features */}
              {indFeatures.length > 0 && (
                <div className="space-y-2 border-t border-indigo-200/60 dark:border-indigo-900/50 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Gift className="h-3.5 w-3.5 text-emerald-500" />
                      Complimentary Free Feature Overrides
                    </span>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={handleSaveCustomFeatures}
                      className="rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                    >
                      Save Overrides
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {indFeatures.map((feat) => {
                      const active = customFreeFeatures.includes(feat.key);
                      return (
                        <button
                          key={feat.key}
                          type="button"
                          onClick={() =>
                            setCustomFreeFeatures((prev) =>
                              prev.includes(feat.key)
                                ? prev.filter((k) => k !== feat.key)
                                : [...prev, feat.key],
                            )
                          }
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15"
                              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                          }`}
                        >
                          <div
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              active
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {active && <Check className="h-3 w-3" />}
                          </div>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {feat.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Academic Grades */}
          {data.grades?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-4 py-3 font-bold text-slate-900 dark:text-white">
                <Award className="h-4 w-4 text-amber-500" />
                Recent Academic Grades ({data.grades.length})
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {data.grades.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between px-4 py-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {g.subject?.name || "Subject"}{" "}
                        <span className="text-slate-400">
                          ({g.subject?.courseCode})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {g.term?.name || "Term"}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {g.totalScore}%
                      </span>{" "}
                      <StatusBadge label={g.letterGrade} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* E-Library & Wallet Transactions */}
          {(user.marketplacePurchases?.length > 0 ||
            user.wallet?.transactions?.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-4 py-2.5 font-bold">
                  <BookOpen className="h-4 w-4 text-cyan-500" />
                  E-Library Purchases ({user.marketplacePurchases?.length || 0})
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {(user.marketplacePurchases || []).map((p: any) => (
                    <div key={p.id} className="px-4 py-2">
                      <p className="font-semibold truncate text-slate-900 dark:text-white">
                        {p.item?.title}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {formatNairaFromKobo(p.amountPaidKobo)} ·{" "}
                        {formatDate(p.purchasedAt)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 px-4 py-2.5 font-bold">
                  <Wallet className="h-4 w-4 text-emerald-500" />
                  Recent Wallet Ledger
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {(user.wallet?.transactions || []).map((tx: any) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between px-4 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {tx.description}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {formatDateTime(tx.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`ml-2 shrink-0 font-bold tabular-nums ${
                          tx.type === "CREDIT"
                            ? "text-emerald-600"
                            : "text-rose-500"
                        }`}
                      >
                        {tx.type === "CREDIT" ? "+" : "-"}
                        {formatNairaFromKobo(tx.amountKobo)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Recent Audit Events */}
          {data.recentAuditLogs?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-2.5 font-bold">
                User Activity Audit Trail
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {data.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between px-4 py-2 text-[11px]"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {log.action}
                    </span>
                    <span className="text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </SlideOverDrawer>
  );
}
