"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  FileText,
  GraduationCap,
  Megaphone,
  PauseCircle,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatDate, formatRelativeTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton, EmptyState, ErrorState } from "@/components/ui/DataState";

type SubTab = "PARENTS" | "CIRCULARS" | "ADS" | "ADMISSIONS";

export function ParentAdmissionsHubTab() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<SubTab>("PARENTS");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["sa", "parent-ecosystem", debouncedSearch],
    queryFn: () =>
      commsApi.getParentEcosystemOverview({
        search: debouncedSearch || undefined,
      }),
  });

  const summary = data?.summary || {
    totalParents: 0,
    totalParentChildLinks: 0,
    totalCircularsSent: 0,
    totalCircularRecipients: 0,
    totalCircularEmailsSent: 0,
    totalSchoolAds: 0,
    activeSchoolAds: 0,
    totalAdImpressions: 0,
    totalAdClicks: 0,
    totalAdApplications: 0,
    totalAdmissionApplications: 0,
    submittedAdmissions: 0,
    acceptedAdmissions: 0,
    rejectedAdmissions: 0,
    admissionsOpenSchools: 0,
  };

  const handleModerateAd = async (
    adId: string,
    status: "ACTIVE" | "PAUSED" | "REJECTED",
  ) => {
    setBusyId(adId);
    try {
      const res = await commsApi.moderateSchoolAd(adId, { status });
      toast.success(res.message || `Ad status updated to ${status}`);
      void queryClient.invalidateQueries({ queryKey: ["sa", "parent-ecosystem"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Executive Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Parent Accounts &amp; Links
            </span>
            <Users className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.totalParents}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.totalParentChildLinks} verified parent-child link(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Multi-Channel Circulars
            </span>
            <FileText className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.totalCircularsSent}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.totalCircularRecipients.toLocaleString()} recipients ·{" "}
            {summary.totalCircularEmailsSent.toLocaleString()} emails
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Independent School Ads
            </span>
            <Megaphone className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.activeSchoolAds}{" "}
            <span className="text-xs font-normal text-slate-400">
              / {summary.totalSchoolAds} active
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.totalAdImpressions.toLocaleString()} views ·{" "}
            {summary.totalAdClicks.toLocaleString()} clicks ·{" "}
            {summary.totalAdApplications} apps
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              Admission Applications
            </span>
            <GraduationCap className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.totalAdmissionApplications}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {summary.acceptedAdmissions} accepted · {summary.submittedAdmissions}{" "}
            pending · {summary.admissionsOpenSchools} schools open
          </p>
        </div>
      </div>

      {/* Sub-Tabs + Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            {
              key: "PARENTS" as const,
              label: `Parent-Child Links (${data?.parentLinks?.length ?? 0})`,
            },
            {
              key: "CIRCULARS" as const,
              label: `School Circulars (${data?.circulars?.length ?? 0})`,
            },
            {
              key: "ADS" as const,
              label: `Independent School Ads (${data?.schoolAds?.length ?? 0})`,
            },
            {
              key: "ADMISSIONS" as const,
              label: `Admission Applications (${data?.admissionApplications?.length ?? 0})`,
            },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubTab(t.key)}
              className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer ${
                subTab === t.key
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search parent, child, school, or ref..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-1.5 pl-8 pr-3"
          />
        </div>
      </div>

      {isError && !data ? (
            <ErrorState
              title="Couldn't load parent & admissions data"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : subTab === "PARENTS" ? (
        !data?.parentLinks?.length ? (
          <EmptyState
            icon={Users}
            title="No parent-child links yet"
            description="When School Admins provision parent accounts or parents link their children using School Code + Matric/Admission No, they appear here."
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Parent / Guardian</th>
                  <th className="px-4 py-3">Relationship</th>
                  <th className="px-4 py-3">Linked Student</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Permissions</th>
                  <th className="px-4 py-3">Linked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.parentLinks.map((pl: any) => (
                  <tr key={pl.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <UserAvatar
                          avatarUrl={pl.parent?.avatarUrl}
                          name={pl.parent?.fullName}
                          email={pl.parent?.email}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {pl.parent?.fullName || pl.parent?.email}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {pl.parent?.email} · {pl.parent?.loginId || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={pl.relationship} tone="indigo" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[160px]">
                      <UserAvatar
                        avatarUrl={pl.student?.avatarUrl}
                        name={pl.student?.fullName}
                        email={pl.student?.email}
                        size="sm"
                      />
                      <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {pl.student?.fullName || pl.student?.email}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {pl.student?.studentProfile?.matricOrAdmissionNo || "—"} ·{" "}
                        {pl.student?.studentProfile?.schoolClass?.name ||
                          pl.student?.studentProfile?.level ||
                          "—"}
                      </p>
                      </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <SchoolLogo
                          logoUrl={pl.school?.logoUrl}
                          name={pl.school?.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {pl.school?.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {pl.school?.schoolCode} · {pl.school?.institutionType}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {pl.canViewGrades && <StatusBadge label="Grades" tone="emerald" />}
                        {pl.canViewAttendance && <StatusBadge label="Attendance" tone="emerald" />}
                        {pl.canViewFees && <StatusBadge label="Fees" tone="emerald" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatRelativeTime(pl.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : subTab === "CIRCULARS" ? (
        !data?.circulars?.length ? (
          <EmptyState
            icon={FileText}
            title="No school circulars dispatched yet"
            description="Multi-channel parent & student circulars published by School Admins appear here."
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Reference &amp; Title</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Audience &amp; Category</th>
                  <th className="px-4 py-3">Channels</th>
                  <th className="px-4 py-3 text-right">Reach</th>
                  <th className="px-4 py-3">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.circulars.map((c: any) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                        {c.referenceNo}
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white line-clamp-1">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {c.body}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <SchoolLogo
                          logoUrl={c.school?.logoUrl}
                          name={c.school?.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {c.school?.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {c.school?.schoolCode}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <StatusBadge label={c.category} />
                        <StatusBadge label={c.targetAudience} tone="slate" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(c.channels || []).map((ch: string) => (
                          <span
                            key={ch}
                            className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {c.recipientCount} recipients
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {c.emailSentCount} emails
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(c.publishedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : subTab === "ADS" ? (
        !data?.schoolAds?.length ? (
          <EmptyState
            icon={Megaphone}
            title="No independent school ad campaigns yet"
            description="Campaigns created by School Admins to attract Independent students appear here for moderation and performance tracking."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.schoolAds.map((ad: any) => (
              <div
                key={ad.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SchoolLogo
                        logoUrl={ad.school?.logoUrl}
                        name={ad.school?.name}
                        size="md"
                      />
                      <div className="min-w-0">
                      <p className="font-bold text-indigo-600 dark:text-indigo-400">
                        {ad.school?.name} ({ad.school?.schoolCode})
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Served strictly to Independent Learner Portals
                      </p>
                      </div>
                    </div>
                    <StatusBadge
                      label={ad.status}
                      tone={
                        ad.status === "ACTIVE"
                          ? "emerald"
                          : ad.status === "REJECTED"
                            ? "rose"
                            : "amber"
                      }
                    />
                  </div>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ad.headline}
                  </h4>
                  {ad.subheadline && (
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      {ad.subheadline}
                    </p>
                  )}
                  <p className="text-slate-600 dark:text-slate-400 line-clamp-2">
                    {ad.description}
                  </p>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 text-center">
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Impressions
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {ad.impressionsCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Clicks
                      </p>
                      <p className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {ad.clicksCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-400">
                        Admissions
                      </p>
                      <p className="font-bold text-emerald-600 tabular-nums">
                        {ad.applicationsCount}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  {ad.status !== "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busyId === ad.id}
                      onClick={() => handleModerateAd(ad.id, "ACTIVE")}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Activate
                    </button>
                  )}
                  {ad.status === "ACTIVE" && (
                    <button
                      type="button"
                      disabled={busyId === ad.id}
                      onClick={() => handleModerateAd(ad.id, "PAUSED")}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-700 px-3 py-1.5 font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" /> Pause
                    </button>
                  )}
                  {ad.status !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={busyId === ad.id}
                      onClick={() => handleModerateAd(ad.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-300 dark:border-rose-800 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : !data?.admissionApplications?.length ? (
        <EmptyState
          icon={GraduationCap}
          title="No admission applications submitted yet"
          description="Applications submitted by Independent learners through the Public Schools Directory appear here."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">App No &amp; Applicant</th>
                <th className="px-4 py-3">Target Institution</th>
                <th className="px-4 py-3">Class / Level &amp; Dept</th>
                <th className="px-4 py-3">Guardian Contact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.admissionApplications.map((app: any) => (
                <tr key={app.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                      {app.applicationNumber}
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {app.applicantFullName}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {app.applicantEmail} · {app.applicantPhone}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-[180px]">
                      <SchoolLogo
                        logoUrl={app.school?.logoUrl}
                        name={app.school?.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {app.school?.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {app.school?.schoolCode} · {app.school?.institutionType}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {app.applyingForClassOrLevel}
                    </p>
                    {app.preferredDepartment && (
                      <p className="text-[11px] text-slate-400">
                        {app.preferredDepartment}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-700 dark:text-slate-300">
                      {app.guardianName || "—"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {app.guardianPhone || app.guardianEmail || "—"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={app.status}
                      tone={
                        app.status === "ACCEPTED"
                          ? "emerald"
                          : app.status === "REJECTED"
                            ? "rose"
                            : "amber"
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatDate(app.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
