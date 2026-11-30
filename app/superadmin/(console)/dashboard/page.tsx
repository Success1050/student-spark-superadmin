"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Award,
  Building2,
  CreditCard,
  Globe2,
  GraduationCap,
  Plus,
  RefreshCw,
  School,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useDashboardAnalytics } from "@/hooks/useSuperAdminQueries";
import type {
  AnalyticsRange,
  TopInstitutionRow,
} from "@/lib/types/super-admin";
import {
  formatCompactNumber,
  formatNaira,
  formatNairaFromKobo,
  formatRelativeTime,
} from "@/lib/utils/format";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

// Lazy-load Recharts bundle client-side so dashboard shell paints instantaneously
const AnalyticsCharts = dynamic(
  () =>
    import("@/components/features/dashboard/AnalyticsCharts").then(
      (m) => m.AnalyticsCharts,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="h-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 animate-pulse" />
        <div className="h-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 animate-pulse" />
      </div>
    ),
  },
);

const PlanAdoptionCard = dynamic(
  () =>
    import("@/components/features/dashboard/AnalyticsCharts").then(
      (m) => m.PlanAdoptionCard,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 animate-pulse" />
    ),
  },
);

export default function DashboardPage() {
  const router = useRouter();
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [leaderboardCategory, setLeaderboardCategory] = useState<
    "TERTIARY" | "NON_TERTIARY" | "INDEPENDENT"
  >("TERTIARY");
  const [leaderboardSubType, setLeaderboardSubType] = useState<
    "ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "OTHER"
  >("ALL");
  const [leaderboardSort, setLeaderboardSort] = useState<
    "ACADEMIC_SCORE" | "USERS" | "AVG_GRADE" | "ATTENDANCE" | "RATING"
  >("ACADEMIC_SCORE");

  const { data, isLoading, isFetching, isError, error, refetch } = useDashboardAnalytics(range);

  const displayedTopInstitutions = useMemo(() => {
    if (leaderboardCategory === "INDEPENDENT") return [];
    const baseList: TopInstitutionRow[] =
      leaderboardCategory === "TERTIARY"
        ? data?.topTertiaryInstitutions || []
        : data?.topNonTertiaryInstitutions || [];

    const filtered =
      leaderboardSubType === "ALL"
        ? baseList
        : baseList.filter(
            (inst) => inst.institutionType === leaderboardSubType,
          );

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (leaderboardSort) {
        case "USERS":
          return b.totalUsers - a.totalUsers;
        case "AVG_GRADE":
          return b.avgGrade - a.avgGrade;
        case "ATTENDANCE":
          return b.attendanceRate - a.attendanceRate;
        case "RATING":
          return b.ratingScore - a.ratingScore;
        case "ACADEMIC_SCORE":
        default:
          return b.academicScore !== a.academicScore
            ? b.academicScore - a.academicScore
            : b.totalUsers - a.totalUsers;
      }
    });
    return sorted;
  }, [
    data?.topTertiaryInstitutions,
    data?.topNonTertiaryInstitutions,
    leaderboardCategory,
    leaderboardSubType,
    leaderboardSort,
  ]);

  const displayedIndependentScholars = data?.topIndependentScholars || [];

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn't load platform analytics"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }

  if (isLoading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 animate-pulse"
            />
          ))}
        </div>
        <DataTableSkeleton rows={6} />
      </div>
    );
  }

  const kpis = data?.kpis;
  const totalPending =
    (kpis?.badges?.pendingOpportunities || 0) +
    (kpis?.badges?.pendingBooks || 0) +
    (kpis?.badges?.pendingWithdrawals || 0);

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Executive Platform Telemetry
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time health, growth/decline, academic performance, and revenue across StudentSpark.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            {(["30d", "90d", "12m"] as AnalyticsRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  range === r
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <Link
            href="/superadmin/institutions?onboard=1"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Onboard School
          </Link>

          <Link
            href="/superadmin/research"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            AI Research
          </Link>
        </div>
      </div>

      {/* Billing Enforcement Status Strip */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
            <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-500" />
            Subscription Billing Mode:
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              kpis?.billingEnforcement?.enforceInstitutionSubscriptions
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            Institutions:{" "}
            {kpis?.billingEnforcement?.enforceInstitutionSubscriptions
              ? "Billing Enforced"
              : "Free Launch Mode"}
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              kpis?.billingEnforcement?.enforceIndependentSubscriptions
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            Independents:{" "}
            {kpis?.billingEnforcement?.enforceIndependentSubscriptions
              ? "Billing Enforced"
              : "Free Launch Mode"}
          </span>

          {(kpis?.users?.suspendedUsersCount ?? 0) > 0 && (
            <Link
              href="/superadmin/institutions?tab=users&status=SUSPENDED"
              className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/25"
            >
              {kpis?.users?.suspendedUsersCount} Suspended Users
            </Link>
          )}
        </div>

        <Link
          href="/superadmin/subscriptions"
          className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          1-Click Enforcement →
        </Link>
      </div>

      {/* 6 Primary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          title="Institutions Onboarded"
          value={kpis?.institutions.total ?? 0}
          subtitle={`${kpis?.institutions.tertiaryCount ?? 0} Tertiary · ${kpis?.institutions.nonTertiaryCount ?? 0} Non-Tertiary`}
          icon={Building2}
          accent="indigo"
          delta={{
            label: `${kpis?.institutions.suspended ?? 0} suspended`,
            positive: (kpis?.institutions.suspended ?? 0) === 0,
          }}
          onClick={() => router.push("/superadmin/institutions")}
        />

        <KpiCard
          title="Total Platform Users"
          value={formatCompactNumber(kpis?.users.total ?? 0)}
          subtitle={`${kpis?.users.activeLast30d ?? 0} active (30d) · ${kpis?.users.inactive30d ?? 0} dormant`}
          icon={Users}
          accent="emerald"
          delta={{
            label: `${(kpis?.users.growthDeltaPercent ?? 0) >= 0 ? "+" : ""}${kpis?.users.growthDeltaPercent ?? 0}% (${kpis?.users.retentionRatePercent ?? 0}% retained)`,
            positive: (kpis?.users.growthDeltaPercent ?? 0) >= 0,
          }}
          onClick={() => router.push("/superadmin/institutions?tab=users")}
        />

        <KpiCard
          title="Estimated Monthly MRR"
          value={formatNaira(kpis?.financials.estimatedMrrNaira)}
          subtitle={`Recorded Subscriptions: ${formatNaira(kpis?.financials.subscriptionRevenueNaira)}`}
          icon={TrendingUp}
          accent="violet"
          delta={{
            label: `${kpis?.institutions.paidInstitutionsCount ?? 0} paid · ${kpis?.institutions.freeInstitutionsCount ?? 0} free`,
          }}
          onClick={() => router.push("/superadmin/subscriptions")}
        />

        <KpiCard
          title="E-Library GMV & Share"
          value={formatNairaFromKobo(kpis?.financials.marketplaceGmvKobo)}
          subtitle={`Platform Revenue: ${formatNairaFromKobo(kpis?.financials.marketplaceCommissionKobo)}`}
          icon={Wallet}
          accent="cyan"
          delta={{
            label: `${kpis?.financials.marketplaceSalesCount ?? 0} book sales`,
            positive: true,
          }}
          onClick={() => router.push("/superadmin/operations?tab=marketplace")}
        />

        <KpiCard
          title="Paystack Convenience Fees"
          value={formatNairaFromKobo(kpis?.financials.paystackConvenienceFeeKobo)}
          subtitle={`Pending Withdrawals: ${formatNairaFromKobo(kpis?.financials.pendingWithdrawalsKobo)}`}
          icon={CreditCard}
          accent="amber"
          onClick={() => router.push("/superadmin/operations?tab=revenue")}
        />

        <KpiCard
          title="Pending Review Queue"
          value={totalPending}
          subtitle={`${kpis?.badges.pendingOpportunities ?? 0} opps · ${kpis?.badges.pendingBooks ?? 0} books · ${kpis?.badges.pendingWithdrawals ?? 0} payouts`}
          icon={totalPending > 0 ? ShieldAlert : Globe2}
          accent={totalPending > 0 ? "rose" : "emerald"}
          delta={{
            label:
              totalPending > 0 ? "Needs SuperAdmin review" : "All caught up",
            positive: totalPending === 0,
          }}
          onClick={() =>
            router.push(
              (kpis?.badges.pendingOpportunities ?? 0) > 0
                ? "/superadmin/research"
                : "/superadmin/operations?tab=withdrawals",
            )
          }
        />
      </div>

      {/* Dedicated Independent Learners Telemetry Card */}
      <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/50 bg-gradient-to-br from-white via-indigo-50/30 to-violet-50/40 dark:from-slate-900/90 dark:via-slate-900 dark:to-indigo-950/30 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Independent Learners Telemetry
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Non-institutional self-registered scholars using AI Study Tools, PQ Predictor, Communities &amp; E-Library.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/superadmin/institutions?tab=users&category=INDEPENDENT"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Inspect Independent Learners →
            </Link>
            <Link
              href="/superadmin/subscriptions?audience=INDEPENDENT"
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500"
            >
              Configure Independent Plans →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Total Independents
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {(kpis?.independents?.total ?? kpis?.users.independentUsers ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] text-slate-500">
              +{kpis?.independents?.newInRange ?? 0} in {range.toUpperCase()}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Active (30d) &amp; Retention
            </p>
            <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {(kpis?.independents?.activeLast30d ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] text-slate-500">
              {kpis?.independents?.retentionRatePercent ?? 0}% retained · {kpis?.independents?.inactive30d ?? 0} dormant
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Growth Delta
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                (kpis?.independents?.growthDeltaPercent ?? 0) >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-500"
              }`}
            >
              {(kpis?.independents?.growthDeltaPercent ?? 0) >= 0 ? "+" : ""}
              {kpis?.independents?.growthDeltaPercent ?? 0}%
            </p>
            <p className="text-[10px] text-slate-500">
              {kpis?.independents?.activeLast7d ?? 0} active last 7d
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Plan Mix (Paid / Free)
            </p>
            <p className="mt-1 text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {kpis?.independents?.paidCount ?? 0} / {kpis?.independents?.freeCount ?? 0}
            </p>
            <p className="text-[10px] text-slate-500">
              {kpis?.billingEnforcement?.enforceIndependentSubscriptions
                ? "Billing enforced"
                : "Free launch mode"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Independent Est. MRR
            </p>
            <p className="mt-1 text-lg font-bold text-violet-600 dark:text-violet-400 tabular-nums">
              {formatNaira(kpis?.independents?.estimatedMrrNaira ?? 0)}
            </p>
            <p className="text-[10px] text-slate-500">
              School MRR: {formatNaira(kpis?.financials?.institutionMrrNaira ?? 0)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase text-slate-400">
              Suspended Accounts
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                (kpis?.independents?.suspended ?? 0) > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {kpis?.independents?.suspended ?? 0}
            </p>
            <p className="text-[10px] text-slate-500">
              Platform suspended: {kpis?.users?.suspendedUsersCount ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Charts */}
      {data && <AnalyticsCharts data={data} />}

      {/* Top Performing Institutions & Independent Scholars Leaderboard */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-slate-200/80 dark:border-slate-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-2.5">
            <Award className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {leaderboardCategory === "INDEPENDENT"
                  ? "Top Independent Scholars Leaderboard"
                  : `Top Performing Institutions (${
                      leaderboardCategory === "TERTIARY"
                        ? "Tertiary"
                        : "Non-Tertiary"
                    })`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {leaderboardCategory === "INDEPENDENT"
                  ? "Highest-performing non-institutional learners ranked by XP points and daily study streaks."
                  : "Ranked independently — Tertiary and Non-Tertiary institutions are never combined."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setLeaderboardCategory("TERTIARY");
                  setLeaderboardSubType("ALL");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  leaderboardCategory === "TERTIARY"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Tertiary ({data?.topTertiaryInstitutions?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaderboardCategory("NON_TERTIARY");
                  setLeaderboardSubType("ALL");
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  leaderboardCategory === "NON_TERTIARY"
                    ? "bg-cyan-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <School className="h-3.5 w-3.5" />
                Non-Tertiary ({data?.topNonTertiaryInstitutions?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setLeaderboardCategory("INDEPENDENT")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  leaderboardCategory === "INDEPENDENT"
                    ? "bg-violet-600 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Independent Scholars ({displayedIndependentScholars.length})
              </button>
            </div>

            {leaderboardCategory !== "INDEPENDENT" && (
              <>
                <select
                  value={leaderboardSubType}
                  onChange={(e) =>
                    setLeaderboardSubType(
                      e.target.value as
                        | "ALL"
                        | "UNIVERSITY"
                        | "POLYTECHNIC"
                        | "SECONDARY"
                        | "OTHER",
                    )
                  }
                  aria-label="Filter leaderboard by institution sub-type"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  {leaderboardCategory === "TERTIARY" ? (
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
                  value={leaderboardSort}
                  onChange={(e) =>
                    setLeaderboardSort(
                      e.target.value as
                        | "ACADEMIC_SCORE"
                        | "USERS"
                        | "AVG_GRADE"
                        | "ATTENDANCE"
                        | "RATING",
                    )
                  }
                  aria-label="Sort top performing institutions"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ACADEMIC_SCORE">Sort: Academic Score</option>
                  <option value="USERS">Sort: Total Users</option>
                  <option value="AVG_GRADE">Sort: Avg Grade</option>
                  <option value="ATTENDANCE">Sort: Attendance</option>
                  <option value="RATING">Sort: Rating</option>
                </select>
              </>
            )}

            <Link
              href={
                leaderboardCategory === "INDEPENDENT"
                  ? "/superadmin/institutions?tab=users&category=INDEPENDENT"
                  : `/superadmin/institutions?category=${leaderboardCategory}`
              }
              className="ml-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              View All →
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          {leaderboardCategory === "INDEPENDENT" ? (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Scholar</th>
                  <th className="px-4 py-3">Plan Tier</th>
                  <th className="px-4 py-3 text-right">XP Points</th>
                  <th className="px-4 py-3 text-right">Streak</th>
                  <th className="px-4 py-3">Account Status</th>
                  <th className="px-4 py-3">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayedIndependentScholars.map((scholar, index) => (
                  <tr
                    key={scholar.id}
                    onClick={() =>
                      router.push(
                        `/superadmin/institutions?tab=users&category=INDEPENDENT&userId=${scholar.id}`,
                      )
                    }
                    className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {index === 0
                        ? "🥇"
                        : index === 1
                          ? "🥈"
                          : index === 2
                            ? "🥉"
                            : index + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <UserAvatar
                          avatarUrl={scholar.avatarUrl}
                          name={scholar.fullName}
                          email={scholar.email}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-white">
                            {scholar.fullName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{scholar.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={scholar.plan.toUpperCase()}
                        tone={scholar.plan === "free" ? "slate" : "indigo"}
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                      {scholar.xpPoints.toLocaleString()} XP
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {scholar.streak}d
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={scholar.isSuspended ? "SUSPENDED" : "ACTIVE"}
                        tone={scholar.isSuspended ? "rose" : "emerald"}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatRelativeTime(scholar.lastLoginAt || scholar.createdAt)}
                    </td>
                  </tr>
                ))}
                {displayedIndependentScholars.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No independent scholars registered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Users</th>
                  <th className="px-4 py-3 text-right">Avg Grade</th>
                  <th className="px-4 py-3 text-right">Attendance</th>
                  <th className="px-4 py-3">Academic Score</th>
                  <th className="px-4 py-3 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayedTopInstitutions.map((inst, index) => (
                  <tr
                    key={inst.id}
                    onClick={() => router.push(`/superadmin/institutions?schoolId=${inst.id}`)}
                    className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {index === 0
                        ? "🥇"
                        : index === 1
                          ? "🥈"
                          : index === 2
                            ? "🥉"
                            : index + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[200px]">
                        <SchoolLogo logoUrl={inst.logoUrl} name={inst.name} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {inst.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {inst.schoolCode} · {inst.tierName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={inst.institutionType} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {inst.totalUsers.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {inst.avgGrade > 0 ? `${inst.avgGrade}%` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {inst.attendanceRate > 0 ? `${inst.attendanceRate}%` : "—"}
                    </td>
                    <td className="px-4 py-3 min-w-[130px]">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500"
                            style={{
                              width: `${Math.min(100, Math.max(4, inst.academicScore))}%`,
                            }}
                          />
                        </div>
                        <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">
                          {inst.academicScore}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-amber-500 tabular-nums">
                      ★ {inst.ratingScore.toFixed(1)}
                    </td>
                  </tr>
                ))}
                {displayedTopInstitutions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No{" "}
                      {leaderboardCategory === "TERTIARY"
                        ? "Tertiary"
                        : "Non-Tertiary"}{" "}
                      institutions match this filter yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Bottom Grid: Plan Adoption + Audit Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {data && <PlanAdoptionCard data={data} />}

        {/* Live Platform Activity Feed */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs overflow-hidden flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 px-5 py-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Audit Trail
              </h3>
            </div>
            <Link
              href="/superadmin/operations?tab=audit"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Logs →
            </Link>
          </div>

          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[420px]">
            {(data?.recentActivity || []).map((log) => (
              <div key={log.id} className="flex items-start gap-2.5 px-5 py-3 text-xs">
                <UserAvatar
                  avatarUrl={log.user?.avatarUrl}
                  name={log.user?.fullName || log.actorName}
                  email={log.user?.email || log.actorEmail || log.actorRole || "System"}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {log.action.replace(/_/g, " ")}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {log.actorEmail || log.actorName || log.actorRole || "System"}
                    </span>
                    {log.school?.name && (
                      <>
                        <span className="shrink-0">·</span>
                        <SchoolLogo
                          logoUrl={log.school.logoUrl}
                          name={log.school.name}
                          size="xs"
                          className="!h-4 !w-4 !rounded-md !text-[7px]"
                        />
                        <span className="truncate">{log.school.name}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {(data?.recentActivity || []).length === 0 && (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No recent platform activity logged.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
