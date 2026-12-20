"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Layers, Search, Settings } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function SchoolAdminClassesPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [search, setSearch] = useState("");

  const { data: hierarchy, isLoading } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const classes = (hierarchy?.allClasses || []).filter((c: any) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      (c.name || "").toLowerCase().includes(q) ||
      (c.department?.name || "").toLowerCase().includes(q) ||
      (c.inviteCode || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Classes & Academic Cohorts"
        title="Classes, Form Teachers & Arms"
        subtitle="Inspect student rosters, subject counts, invite codes, and top performers per class."
        actions={
          <Link
            data-tour="classes-manage"
            href="/school-admin/hierarchy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Settings className="h-3.5 w-3.5" />
            Manage Hierarchy
          </Link>
        }
      />

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/80 p-4 shadow-xs">
        <div data-tour="classes-search" className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search class name, department, or invite code..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : classes.length === 0 ? (
        <EmptyState icon={Layers} title="No classes configured" description="Create classes in the Units & Hierarchy builder." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          {classes.map((c: any, i: number) => (
            <Link
              key={c.id}
              data-tour={i === 0 ? "classes-card" : undefined}
              href={`/school-admin/classes/${c.id}`}
              className="group rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs transition-all hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-600">
                    {c.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {c.department?.name || "General Curriculum"}
                  </p>
                </div>
                <StatusBadge status={c.inviteCode} variant="indigo" />
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 text-slate-600 dark:text-slate-400">
                <span>
                  Students: <strong>{c._count?.studentProfiles ?? 0}</strong> · Subjects:{" "}
                  <strong>{c._count?.subjects ?? 0}</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400">
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>

              {c.formTeacher && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                  Form Teacher: {c.formTeacher.fullName}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
