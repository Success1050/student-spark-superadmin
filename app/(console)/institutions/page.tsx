"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  GraduationCap,
  Plus,
  School,
  Search,
  Users,
} from "lucide-react";
import {
  useGlobalUsersList,
  useInstitutionsList,
  useSubscriptionTiers,
} from "@/hooks/useSuperAdminQueries";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDate, formatRelativeTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import {
  ErrorState,
  DataTableSkeleton,
  EmptyState,
  PaginationBar,
} from "@/components/ui/DataState";
import { OnboardInstitutionModal } from "@/components/features/institutions/OnboardInstitutionModal";
import { InstitutionDossierDrawer } from "@/components/features/institutions/InstitutionDossierDrawer";
import { UserInspectorDrawer } from "@/components/features/institutions/UserInspectorDrawer";

function InstitutionsAndUsersContent() {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab")?.toLowerCase() === "users"
      ? "USERS"
      : "INSTITUTIONS";

  const initialCategory =
    searchParams.get("category") === "NON_TERTIARY"
      ? "NON_TERTIARY"
      : "TERTIARY";

  const initialUserCat =
    searchParams.get("category") === "INDEPENDENT" ||
    searchParams.get("category") === "TERTIARY" ||
    searchParams.get("category") === "NON_TERTIARY"
      ? searchParams.get("category")!
      : "ALL";

  const initialUserStatus =
    searchParams.get("status") === "SUSPENDED" ? "SUSPENDED" : "ALL";

  const [mode, setMode] = useState<"INSTITUTIONS" | "USERS">(initialTab);
  const [onboardOpen, setOnboardOpen] = useState(
    searchParams.get("onboard") === "1",
  );
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(
    searchParams.get("schoolId"),
  );
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    searchParams.get("userId"),
  );

  // Institutions Filters (Tertiary and Non-Tertiary strictly separated)
  const [instSearch, setInstSearch] = useState("");
  const debouncedInstSearch = useDebouncedValue(instSearch, 300);
  const [category, setCategory] = useState<"TERTIARY" | "NON_TERTIARY">(
    initialCategory,
  );
  const [institutionType, setInstitutionType] = useState<
    "ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "OTHER"
  >("ALL");
  const [instStatus, setInstStatus] = useState("ALL");
  const [tierFilter, setTierFilter] = useState("");
  const [sortBy, setSortBy] = useState("NEWEST");
  const [instPage, setInstPage] = useState(1);

  // Users Filters
  const [userSearch, setUserSearch] = useState("");
  const debouncedUserSearch = useDebouncedValue(userSearch, 300);
  const [userRole, setUserRole] = useState("ALL");
  const [userCat, setUserCat] = useState(initialUserCat);
  const [userStatus, setUserStatus] = useState(initialUserStatus);
  const [userPlan, setUserPlan] = useState("ALL");
  const [userPage, setUserPage] = useState(1);

  // Sync deep URL jumps from Command Search / Dashboard
  useEffect(() => {
    const sid = searchParams.get("schoolId");
    const uid = searchParams.get("userId");
    const t = searchParams.get("tab")?.toLowerCase();
    const cat = searchParams.get("category");
    const st = searchParams.get("status");
    if (t === "users") setMode("USERS");
    if (cat === "TERTIARY" || cat === "NON_TERTIARY") {
      setCategory(cat);
      setInstitutionType("ALL");
      setUserCat(cat);
    } else if (cat === "INDEPENDENT") {
      setUserCat("INDEPENDENT");
    }
    if (st === "SUSPENDED" || st === "ACTIVE") {
      setUserStatus(st);
    }
    if (sid) setSelectedSchoolId(sid);
    if (uid) setSelectedUserId(uid);
  }, [searchParams]);

  const { data: tiersData } = useSubscriptionTiers();

  const filteredTiers = useMemo(() => {
    const all = tiersData?.tiers || [];
    return all.filter(
      (t) =>
        t.institutionCategory === category ||
        t.institutionCategory === "ALL",
    );
  }, [tiersData?.tiers, category]);

  const {
    data: instData,
    isLoading: instLoading,
    isError: instIsError,
    error: instError,
    refetch: refetchInst,
  } = useInstitutionsList(
    {
      search: debouncedInstSearch || undefined,
      category,
      institutionType:
        institutionType !== "ALL" ? institutionType : undefined,
      status: instStatus !== "ALL" ? instStatus : undefined,
      tierId: tierFilter || undefined,
      sortBy: sortBy !== "NEWEST" ? sortBy : undefined,
      page: instPage,
      limit: 20,
    },
    mode === "INSTITUTIONS",
  );

  const {
    data: usersData,
    isLoading: usersLoading,
    isError: usersIsError,
    error: usersError,
    refetch: refetchUsers,
  } = useGlobalUsersList(
    {
      search: debouncedUserSearch || undefined,
      role: userRole !== "ALL" ? userRole : undefined,
      category: userCat !== "ALL" ? userCat : undefined,
      status: userStatus !== "ALL" ? userStatus : undefined,
      plan: userPlan !== "ALL" ? userPlan : undefined,
      page: userPage,
      limit: 25,
    },
    mode === "USERS",
  );

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setMode("INSTITUTIONS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
              mode === "INSTITUTIONS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Building2 className="h-4 w-4" />
            Institutions (
            {instData?.categoryCounts?.total ??
              instData?.pagination?.total ??
              "—"}
            )
          </button>
          <button
            type="button"
            onClick={() => setMode("USERS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
              mode === "USERS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Users className="h-4 w-4" />
            Global Users Directory ({usersData?.pagination?.total ?? "—"})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setOnboardOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Onboard New Institution
        </button>
      </div>

      {mode === "INSTITUTIONS" ? (
        <>
          {/* Strict Category Separation Tabs: Tertiary vs Non-Tertiary */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setCategory("TERTIARY");
                  setInstitutionType("ALL");
                  setTierFilter("");
                  setInstPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 transition-colors cursor-pointer ${
                  category === "TERTIARY"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                Tertiary Institutions
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                    category === "TERTIARY"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {instData?.categoryCounts?.tertiary ?? "—"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategory("NON_TERTIARY");
                  setInstitutionType("ALL");
                  setTierFilter("");
                  setInstPage(1);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 transition-colors cursor-pointer ${
                  category === "NON_TERTIARY"
                    ? "bg-cyan-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <School className="h-4 w-4" />
                Non-Tertiary Schools
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                    category === "NON_TERTIARY"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {instData?.categoryCounts?.nonTertiary ?? "—"}
                </span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {category === "TERTIARY"
                ? "Universities & Polytechnics"
                : "Secondary / K-12 & Other Schools"}
            </p>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 text-xs overflow-hidden">
            <div className="sm:col-span-2 lg:col-span-4 relative min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                value={instSearch}
                onChange={(e) => {
                  setInstSearch(e.target.value);
                  setInstPage(1);
                }}
                placeholder="Search school name, code, handle, or email..."
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={institutionType}
              onChange={(e) => {
                setInstitutionType(
                  e.target.value as
                    | "ALL"
                    | "UNIVERSITY"
                    | "POLYTECHNIC"
                    | "SECONDARY"
                    | "OTHER",
                );
                setInstPage(1);
              }}
              aria-label="Filter by institution sub-type"
              className="lg:col-span-2 w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              {category === "TERTIARY" ? (
                <>
                  <option value="ALL">All Tertiary</option>
                  <option value="UNIVERSITY">Universities</option>
                  <option value="POLYTECHNIC">Polytechnics</option>
                </>
              ) : (
                <>
                  <option value="ALL">All Non-Tertiary</option>
                  <option value="SECONDARY">Secondary / K-12</option>
                  <option value="OTHER">Other Schools</option>
                </>
              )}
            </select>

            <select
              value={instStatus}
              onChange={(e) => {
                setInstStatus(e.target.value);
                setInstPage(1);
              }}
              aria-label="Filter by status"
              className="lg:col-span-2 w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="SUSPENDED">Suspended Only</option>
              <option value="EXPIRED">Plan Expired</option>
            </select>

            <select
              value={tierFilter}
              onChange={(e) => {
                setTierFilter(e.target.value);
                setInstPage(1);
              }}
              aria-label="Filter by subscription plan"
              className="lg:col-span-2 w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Plans</option>
              {filteredTiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setInstPage(1);
              }}
              aria-label="Sort institutions"
              className="lg:col-span-2 w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="NEWEST">Newest</option>
              <option value="RATING">Top Rated</option>
              <option value="USERS">Most Users</option>
              <option value="NAME">A-Z</option>
              <option value="OLDEST">Oldest</option>
            </select>
          </div>

          {instIsError && !instData ? (
            <ErrorState
              title="Couldn't load institutions"
              error={instError}
              onRetry={() => void refetchInst()}
            />
          ) : instLoading ? (
            <DataTableSkeleton rows={6} />
          ) : !instData?.data?.length ? (
            <EmptyState
              icon={Building2}
              title="No institutions match these filters"
              description="Adjust your search query or click Onboard New Institution to add a school."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Institution</th>
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">Subscription Plan</th>
                      <th className="px-4 py-3.5 text-right">Students / Staff</th>
                      <th className="px-4 py-3.5 text-right">Rating</th>
                      <th className="px-4 py-3.5">Joined</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {instData.data.map((school: any) => {
                      const suspended =
                        !school.isActive ||
                        school.subscriptionStatus === "SUSPENDED";
                      return (
                        <tr
                          key={school.id}
                          onClick={() => setSelectedSchoolId(school.id)}
                          className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <SchoolLogo
                                logoUrl={school.logoUrl}
                                name={school.name}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {school.name}
                                </p>
                                <p className="truncate font-mono text-[11px] text-slate-400">
                                  {school.schoolCode} · {school.contactEmail || "—"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge label={school.institutionType} />
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              {school.entitlements?.tierName ||
                                school.tier?.name ||
                                "Free Starter"}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {school.entitlements?.enabledModules?.length ?? 0}{" "}
                              modules active
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {school._count?.studentProfiles ?? 0}
                            </span>{" "}
                            / {school._count?.teacherProfiles ?? 0} staff
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-amber-500 tabular-nums">
                            ★ {(school.ratingScore || 0).toFixed(1)}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500">
                            {formatDate(school.createdAt)}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              label={
                                suspended
                                  ? "SUSPENDED"
                                  : school.entitlements?.isPlanExpired
                                    ? "EXPIRED"
                                    : "ACTIVE"
                              }
                            />
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-indigo-600 dark:text-indigo-400">
                            Open Dossier →
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={instData.pagination.page}
                totalPages={instData.pagination.totalPages}
                total={instData.pagination.total}
                onPageChange={setInstPage}
              />
            </div>
          )}
        </>
      ) : (
        <>
          {/* Segment Quick Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              {
                id: "ALL",
                label: `All (${usersData?.segmentCounts?.total ?? usersData?.pagination?.total ?? 0})`,
                active: userCat === "ALL" && userStatus === "ALL",
                onClick: () => {
                  setUserCat("ALL");
                  setUserStatus("ALL");
                  setUserPage(1);
                },
              },
              {
                id: "INSTITUTIONAL",
                label: `Institutional (${usersData?.segmentCounts?.institutional ?? 0})`,
                active: userCat === "INSTITUTIONAL" && userStatus === "ALL",
                onClick: () => {
                  setUserCat("INSTITUTIONAL");
                  setUserStatus("ALL");
                  setUserPage(1);
                },
              },
              {
                id: "INDEPENDENT",
                label: `Independent Learners (${usersData?.segmentCounts?.independent ?? 0})`,
                active: userCat === "INDEPENDENT" && userStatus === "ALL",
                onClick: () => {
                  setUserCat("INDEPENDENT");
                  setUserRole("ALL");
                  setUserStatus("ALL");
                  setUserPage(1);
                },
              },
              {
                id: "PARENTS",
                label: `Parents & Guardians (${(usersData?.segmentCounts as any)?.parents ?? 0})`,
                active: userCat === "PARENTS" || userRole === "PARENT",
                onClick: () => {
                  setUserCat("PARENTS");
                  setUserRole("PARENT");
                  setUserStatus("ALL");
                  setUserPage(1);
                },
              },
              {
                id: "SUSPENDED",
                label: `Suspended (${usersData?.segmentCounts?.suspended ?? 0})`,
                active: userStatus === "SUSPENDED",
                danger: true,
                onClick: () => {
                  setUserStatus(userStatus === "SUSPENDED" ? "ALL" : "SUSPENDED");
                  setUserPage(1);
                },
              },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={pill.onClick}
                className={`rounded-xl border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                  pill.active
                    ? pill.danger
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-indigo-600 bg-indigo-600 text-white"
                    : pill.danger && (usersData?.segmentCounts?.suspended ?? 0) > 0
                      ? "border-rose-300 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Global Users Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 text-xs overflow-hidden">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
                placeholder="Search name, email, matric no, or staff ID..."
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={userRole}
              onChange={(e) => {
                setUserRole(e.target.value);
                setUserPage(1);
              }}
              className="w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Roles</option>
              <option value="STUDENT">Students</option>
              <option value="TEACHER">Teachers & Lecturers</option>
              <option value="PARENT">Parents & Guardians</option>
              <option value="SCHOOL_ADMIN">School Admins</option>
              <option value="SCHOOL_FINANCE">School Bursars</option>
              <option value="INDEPENDENT">Independent Learners</option>
            </select>

            <select
              value={userCat}
              onChange={(e) => {
                setUserCat(e.target.value);
                setUserPage(1);
              }}
              className="w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Audiences</option>
              <option value="INSTITUTIONAL">Institutional Users</option>
              <option value="TERTIARY">Tertiary Users</option>
              <option value="NON_TERTIARY">Non-Tertiary Users</option>
              <option value="PARENTS">Parents & Guardians</option>
              <option value="INDEPENDENT">Independent Learners</option>
            </select>

            <select
              value={userPlan}
              onChange={(e) => {
                setUserPlan(e.target.value);
                setUserPage(1);
              }}
              className="w-full min-w-0 truncate rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">All Plans</option>
              <option value="free">Free Starter</option>
              <option value="premium">Premium Scholar</option>
              <option value="pro">Unlimited Pro</option>
            </select>
          </div>

          {usersIsError && !usersData ? (
            <ErrorState
              title="Couldn't load users"
              error={usersError}
              onRetry={() => void refetchUsers()}
            />
          ) : usersLoading ? (
            <DataTableSkeleton rows={7} />
          ) : !usersData?.data?.length ? (
            <EmptyState
              icon={Users}
              title="No users found"
              description="Try clearing filters or searching by email/matriculation number."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">User</th>
                      <th className="px-4 py-3.5">Role &amp; Plan</th>
                      <th className="px-4 py-3.5">Institution / ID</th>
                      <th className="px-4 py-3.5 text-right">XP</th>
                      <th className="px-4 py-3.5">Last Active</th>
                      <th className="px-4 py-3.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {usersData.data.map((u: any) => {
                      const suspended = Boolean(
                        u.isSuspended || u.memberships?.[0]?.status === "SUSPENDED",
                      );
                      return (
                        <tr
                          key={u.id}
                          onClick={() => setSelectedUserId(u.id)}
                          className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5 min-w-[200px]">
                              <UserAvatar
                                avatarUrl={u.avatarUrl}
                                name={u.fullName || u.username}
                                email={u.email}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-bold text-slate-900 dark:text-white">
                                    {u.fullName || u.username || u.email}
                                  </p>
                                  {suspended && (
                                    <StatusBadge label="SUSPENDED" tone="rose" />
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-slate-400">{u.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge label={u.role} />
                              {!u.schoolId && (
                                <StatusBadge
                                  label={(u.plan || "free").toUpperCase()}
                                  tone={u.plan === "free" ? "slate" : "indigo"}
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2 min-w-[160px]">
                              {u.school && (
                                <SchoolLogo
                                  logoUrl={u.school.logoUrl}
                                  name={u.school.name}
                                  size="xs"
                                />
                              )}
                              <p className="font-medium text-slate-800 dark:text-slate-200">
                                {u.school?.name ||
                                  (u.role === "PARENT"
                                    ? "Parent / Guardian Portal"
                                    : "Independent Learner")}
                              </p>
                            </div>
                            <p className="font-mono text-[11px] text-slate-400">
                              {Array.isArray(u.parentLinks) &&
                              u.parentLinks.length > 0
                                ? `Parent of ${u.parentLinks
                                    .map((pl: any) => pl.student?.fullName)
                                    .filter(Boolean)
                                    .join(", ")}`
                                : u.studentProfile?.matricOrAdmissionNo ||
                                  u.teacherProfile?.staffId ||
                                  u.loginId ||
                                  "—"}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                            {u.xpPoints?.toLocaleString() || 0}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatRelativeTime(u.lastLoginAt || u.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400">
                            Details →
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={usersData.pagination.page}
                totalPages={usersData.pagination.totalPages}
                total={usersData.pagination.total}
                onPageChange={setUserPage}
              />
            </div>
          )}
        </>
      )}

      {/* Modals & Drawers */}
      <OnboardInstitutionModal
        open={onboardOpen}
        onClose={() => setOnboardOpen(false)}
      />
      <InstitutionDossierDrawer
        schoolId={selectedSchoolId}
        onClose={() => setSelectedSchoolId(null)}
        onSelectUser={(uid) => setSelectedUserId(uid)}
      />
      <UserInspectorDrawer
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
      />
    </div>
  );
}

export default function InstitutionsAndUsersPage() {
  return (
    <Suspense fallback={<DataTableSkeleton rows={6} />}>
      <InstitutionsAndUsersContent />
    </Suspense>
  );
}
