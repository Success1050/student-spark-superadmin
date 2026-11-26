"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useSchoolUsersGrowth } from "@/hooks/useSuperAdminQueries";
import type {
  DashboardAnalyticsResponse,
  InstitutionCategory,
  OnboardingScope,
  UsersGrowthScope,
} from "@/lib/types/super-admin";

const PIE_COLORS = ["#6366F1", "#8B5CF6", "#06B6D4", "#10B981", "#F59E0B"];

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F8FAFC",
  fontSize: "12px",
};

const ONBOARDING_SERIES_CONFIG: Record<
  OnboardingScope,
  {
    bars: Array<{ key: string; name: string; color: string }>;
    line: { key: string; name: string };
  }
> = {
  ALL: {
    bars: [
      { key: "tertiaryNew", name: "Tertiary New", color: "#6366F1" },
      { key: "nonTertiaryNew", name: "Non-Tertiary New", color: "#06B6D4" },
    ],
    line: { key: "cumulativeTotal", name: "Cumulative Schools" },
  },
  TERTIARY: {
    bars: [
      { key: "universityNew", name: "Universities", color: "#6366F1" },
      { key: "polytechnicNew", name: "Polytechnics", color: "#8B5CF6" },
    ],
    line: { key: "tertiaryCumulative", name: "Cumulative Tertiary" },
  },
  NON_TERTIARY: {
    bars: [
      { key: "secondaryNew", name: "Secondary", color: "#06B6D4" },
      { key: "otherNew", name: "Other K-12", color: "#F59E0B" },
    ],
    line: { key: "nonTertiaryCumulative", name: "Cumulative Non-Tertiary" },
  },
  UNIVERSITY: {
    bars: [{ key: "universityNew", name: "New Universities", color: "#6366F1" }],
    line: { key: "universityCumulative", name: "Total Universities" },
  },
  POLYTECHNIC: {
    bars: [{ key: "polytechnicNew", name: "New Polytechnics", color: "#8B5CF6" }],
    line: { key: "polytechnicCumulative", name: "Total Polytechnics" },
  },
  SECONDARY: {
    bars: [{ key: "secondaryNew", name: "New Secondary", color: "#06B6D4" }],
    line: { key: "secondaryCumulative", name: "Total Secondary" },
  },
  OTHER: {
    bars: [{ key: "otherNew", name: "New Other K-12", color: "#F59E0B" }],
    line: { key: "otherCumulative", name: "Total Other K-12" },
  },
};

export function AnalyticsCharts({
  data,
}: {
  data: DashboardAnalyticsResponse;
}) {
  // 1. Schools Onboarding Filter State
  const [onboardingCategory, setOnboardingCategory] =
    useState<InstitutionCategory>("ALL");
  const [onboardingType, setOnboardingType] = useState<
    "ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "OTHER"
  >("ALL");

  const onboardingScope: OnboardingScope =
    onboardingType !== "ALL" ? onboardingType : onboardingCategory;

  const onboardingSummary = data.schoolsOnboarding?.summaryByScope?.[
    onboardingScope
  ] ?? {
    total: data.kpis.institutions.total,
    active: data.kpis.institutions.active,
    suspended: data.kpis.institutions.suspended,
    newInRange: 0,
    growthDeltaPercent: 0,
  };
  const onboardingSeries = data.schoolsOnboarding?.series ?? [];
  const onboardingChartConfig = ONBOARDING_SERIES_CONFIG[onboardingScope];

  const handleOnboardingCategoryClick = (cat: InstitutionCategory) => {
    setOnboardingCategory(cat);
    setOnboardingType("ALL");
  };

  const handleOnboardingTypeChange = (
    val: "ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "OTHER",
  ) => {
    setOnboardingType(val);
    if (val === "UNIVERSITY" || val === "POLYTECHNIC") {
      setOnboardingCategory("TERTIARY");
    } else if (val === "SECONDARY" || val === "OTHER") {
      setOnboardingCategory("NON_TERTIARY");
    }
  };

  // 2. Platform Users Growth Filter State
  const [userGroupScope, setUserGroupScope] = useState<
    "ALL" | "TERTIARY" | "NON_TERTIARY" | "INDEPENDENT"
  >("ALL");
  const [userDetailFilter, setUserDetailFilter] = useState<string>("");

  const selectedSchoolId = userDetailFilter.startsWith("SCHOOL:")
    ? userDetailFilter.slice("SCHOOL:".length)
    : null;
  const selectedUserType = userDetailFilter.startsWith("TYPE:")
    ? (userDetailFilter.slice("TYPE:".length) as
        | "UNIVERSITY"
        | "POLYTECHNIC"
        | "SECONDARY"
        | "OTHER")
    : null;

  const { data: schoolUsersData, isFetching: schoolUsersFetching } =
    useSchoolUsersGrowth(selectedSchoolId, data.range);

  const fallbackUserScope: UsersGrowthScope =
    selectedUserType ?? userGroupScope;

  const activeUserSummary =
    selectedSchoolId && schoolUsersData?.summary
      ? schoolUsersData.summary
      : (data.usersGrowth?.summaryByScope?.[fallbackUserScope] ?? {
          total: data.kpis.users.total,
          newInRange: 0,
          active30d: data.kpis.users.activeLast30d,
          inactive30d: data.kpis.users.inactive30d,
          retentionRatePercent: data.kpis.users.retentionRatePercent,
          growthDeltaPercent: data.kpis.users.growthDeltaPercent,
        });

  const activeUserSeries =
    selectedSchoolId && schoolUsersData?.series
      ? schoolUsersData.series
      : (data.usersGrowth?.seriesByScope?.[fallbackUserScope] ??
        data.growthAndDeclineSeries);

  const tertiarySchools = useMemo(
    () => (data.usersGrowth?.schoolsList || []).filter((s) => s.isTertiary),
    [data.usersGrowth?.schoolsList],
  );
  const nonTertiarySchools = useMemo(
    () => (data.usersGrowth?.schoolsList || []).filter((s) => !s.isTertiary),
    [data.usersGrowth?.schoolsList],
  );

  const handleUserGroupClick = (
    group: "ALL" | "TERTIARY" | "NON_TERTIARY" | "INDEPENDENT",
  ) => {
    setUserGroupScope(group);
    setUserDetailFilter("");
  };

  const handleUserDetailChange = (val: string) => {
    setUserDetailFilter(val);
    if (val === "TYPE:UNIVERSITY" || val === "TYPE:POLYTECHNIC") {
      setUserGroupScope("TERTIARY");
    } else if (val === "TYPE:SECONDARY" || val === "TYPE:OTHER") {
      setUserGroupScope("NON_TERTIARY");
    } else if (val.startsWith("SCHOOL:")) {
      const sid = val.slice("SCHOOL:".length);
      const found = data.usersGrowth?.schoolsList?.find((s) => s.id === sid);
      if (found) {
        setUserGroupScope(found.isTertiary ? "TERTIARY" : "NON_TERTIARY");
      }
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* 1. Schools Onboarding Growth & Stats */}
      <div className="min-w-0 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Schools Onboarding Growth & Stats
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tracks new school onboardings and cumulative growth sorted by institution category.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "TERTIARY", label: "Tertiary" },
                  { id: "NON_TERTIARY", label: "Non-Tertiary" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => handleOnboardingCategoryClick(pill.id)}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    onboardingCategory === pill.id
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <select
              value={onboardingType}
              onChange={(e) =>
                handleOnboardingTypeChange(
                  e.target.value as
                    | "ALL"
                    | "UNIVERSITY"
                    | "POLYTECHNIC"
                    | "SECONDARY"
                    | "OTHER",
                )
              }
              aria-label="Filter onboarding chart by institution type"
              className="min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="ALL">
                {onboardingCategory === "TERTIARY"
                  ? "All Tertiary Types"
                  : onboardingCategory === "NON_TERTIARY"
                    ? "All Non-Tertiary"
                    : "All Institution Types"}
              </option>
              {(onboardingCategory === "ALL" ||
                onboardingCategory === "TERTIARY") && (
                <>
                  <option value="UNIVERSITY">Universities</option>
                  <option value="POLYTECHNIC">Polytechnics</option>
                </>
              )}
              {(onboardingCategory === "ALL" ||
                onboardingCategory === "NON_TERTIARY") && (
                <>
                  <option value="SECONDARY">Secondary / K-12</option>
                  <option value="OTHER">Other Schools</option>
                </>
              )}
            </select>
          </div>
        </div>

        {/* Dynamic Stats Strip */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Total Onboarded
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {onboardingSummary.total.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              New ({data.range.toUpperCase()})
            </p>
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              +{onboardingSummary.newInRange.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Active / Suspended
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {onboardingSummary.active} /{" "}
              <span
                className={
                  onboardingSummary.suspended > 0
                    ? "text-rose-500"
                    : "text-slate-400"
                }
              >
                {onboardingSummary.suspended}
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Growth Trend
            </p>
            <p
              className={`text-sm font-bold tabular-nums ${
                onboardingSummary.growthDeltaPercent >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-500"
              }`}
            >
              {onboardingSummary.growthDeltaPercent >= 0 ? "+" : ""}
              {onboardingSummary.growthDeltaPercent}%
            </p>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={onboardingSeries}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#94A3B8"
                strokeOpacity={0.18}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              {onboardingChartConfig.bars.map((bar) => (
                <Bar
                  key={bar.key}
                  dataKey={bar.key}
                  name={bar.name}
                  fill={bar.color}
                  radius={[6, 6, 0, 0]}
                  barSize={18}
                />
              ))}
              <Line
                type="monotone"
                dataKey={onboardingChartConfig.line.key}
                name={onboardingChartConfig.line.name}
                stroke="#10B981"
                strokeWidth={2.4}
                dot={{ r: 3, fill: "#10B981" }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Platform Users Growth vs. Inactivity & Decline */}
      <div className="min-w-0 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Platform Users Growth & Retention
                </h3>
                {schoolUsersFetching && selectedSchoolId && (
                  <span className="text-[10px] font-semibold text-indigo-400">
                    Updating...
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tracks new signups, 30-day active users, and dormant accounts sorted by institution.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "TERTIARY", label: "Tertiary" },
                  { id: "NON_TERTIARY", label: "Non-Tertiary" },
                  { id: "INDEPENDENT", label: "Independent" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => handleUserGroupClick(pill.id)}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    userGroupScope === pill.id && !userDetailFilter
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <select
              value={userDetailFilter}
              onChange={(e) => handleUserDetailChange(e.target.value)}
              aria-label="Filter users growth chart by institution or type"
              className="min-w-0 max-w-full sm:max-w-[230px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none truncate"
            >
              <option value="">All in Selected Group</option>
              <optgroup label="By Institution Type">
                <option value="TYPE:UNIVERSITY">All Universities</option>
                <option value="TYPE:POLYTECHNIC">All Polytechnics</option>
                <option value="TYPE:SECONDARY">All Secondary Schools</option>
                <option value="TYPE:OTHER">All Other Schools</option>
              </optgroup>
              {tertiarySchools.length > 0 && (
                <optgroup label="Tertiary Institutions">
                  {tertiarySchools.map((s) => (
                    <option key={s.id} value={`SCHOOL:${s.id}`}>
                      {s.name} ({s.totalUsers})
                    </option>
                  ))}
                </optgroup>
              )}
              {nonTertiarySchools.length > 0 && (
                <optgroup label="Non-Tertiary Schools">
                  {nonTertiarySchools.map((s) => (
                    <option key={s.id} value={`SCHOOL:${s.id}`}>
                      {s.name} ({s.totalUsers})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        {/* Dynamic Stats Strip */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Total Users
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {activeUserSummary.total.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              New ({data.range.toUpperCase()})
            </p>
            <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              +{activeUserSummary.newInRange.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Active (30d)
            </p>
            <p className="text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {activeUserSummary.active30d.toLocaleString()}{" "}
              <span className="text-[11px] font-medium text-slate-400">
                ({activeUserSummary.retentionRatePercent}%)
              </span>
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              Dormant / Delta
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {activeUserSummary.inactive30d.toLocaleString()}{" "}
              <span
                className={`text-[11px] ${
                  activeUserSummary.growthDeltaPercent >= 0
                    ? "text-emerald-500"
                    : "text-rose-500"
                }`}
              >
                ({activeUserSummary.growthDeltaPercent >= 0 ? "+" : ""}
                {activeUserSummary.growthDeltaPercent}%)
              </span>
            </p>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={activeUserSeries}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="gradActiveUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradNewUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradInactiveUsers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#F43F5E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#94A3B8"
                strokeOpacity={0.18}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Area
                type="monotone"
                dataKey="activeUsers"
                name="Active Users"
                stroke="#6366F1"
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#gradActiveUsers)"
              />
              <Area
                type="monotone"
                dataKey="newUsers"
                name="New Signups"
                stroke="#10B981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradNewUsers)"
              />
              <Area
                type="monotone"
                dataKey="inactiveUsers"
                name="Dormant / Decline"
                stroke="#F43F5E"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#gradInactiveUsers)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function PlanAdoptionCard({
  data,
}: {
  data: DashboardAnalyticsResponse;
}) {
  const [catFilter, setCatFilter] = useState<
    "ALL" | "TERTIARY" | "NON_TERTIARY" | "INDEPENDENT"
  >("ALL");

  const filteredPlans = useMemo(() => {
    if (catFilter === "INDEPENDENT") {
      return (data.distributions.independentPlanAdoption || []).map((item) => {
        const price = typeof item.price === "number" ? item.price : 0;
        const suffix = item.isFree
          ? " (Free)"
          : price > 0
            ? ` (₦${price.toLocaleString()})`
            : "";
        return {
          name: `${item.name}${suffix}`,
          count: item.count ?? 0,
          isFree: Boolean(item.isFree),
        };
      });
    }
    const items = data.distributions.planAdoption || [];
    if (catFilter === "ALL") return items;
    return items.filter(
      (item) =>
        item.institutionCategory === catFilter ||
        item.institutionCategory === "ALL",
    );
  }, [
    data.distributions.planAdoption,
    data.distributions.independentPlanAdoption,
    catFilter,
  ]);

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 shadow-xs flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Plan Adoption & Audience Mix
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {catFilter === "INDEPENDENT"
              ? "Distribution of independent learners across Free, Premium, and Pro plans."
              : "Distribution of schools across subscription tiers."}
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5 text-[11px] font-semibold">
          {(
            [
              { id: "ALL", label: "All Schools" },
              { id: "TERTIARY", label: "Tertiary" },
              { id: "NON_TERTIARY", label: "Non-Tertiary" },
              { id: "INDEPENDENT", label: "Independent" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCatFilter(pill.id)}
              className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                catFilter === pill.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full mt-3">
        {filteredPlans.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            No subscription plans found for this audience yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={filteredPlans}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#94A3B8"
                strokeOpacity={0.15}
                horizontal={false}
              />
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="name"
                width={150}
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar
                dataKey="count"
                name={catFilter === "INDEPENDENT" ? "Learners" : "Schools"}
                radius={[0, 8, 8, 0]}
                barSize={18}
              >
                {filteredPlans.map((_, idx) => (
                  <Cell
                    key={idx}
                    fill={PIE_COLORS[idx % PIE_COLORS.length]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
        {data.distributions.usersByRole.map((r) => (
          <div
            key={r.role}
            className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
          >
            <p className="text-[10px] font-semibold uppercase text-slate-400 truncate">
              {r.label}
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {r.count.toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
