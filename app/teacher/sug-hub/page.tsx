"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Megaphone, Shield, Trophy, Vote } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { campusApi } from "@/lib/api/student-social-campus.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";

export default function TeacherSugHubPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const schoolId = user?.schoolId || "";
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const { data: sug, isLoading } = useQuery({
    queryKey: ["web", "teacher", "sug-overview", schoolId],
    queryFn: () => campusApi.sugOverview(schoolId),
    enabled: Boolean(schoolId && isTertiary),
  });

  if (!isTertiary) {
    return (
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Tertiary Institutions Only"
        title="SUG Governance Unavailable"
        subtitle="Student Union Government (SUG) live elections and executive bulletins only apply to tertiary institutions (Universities & Polytechnics)."
      />
    );
  }

  const elections: any[] = sug?.elections || [];
  const roles: any[] = sug?.roles || [];
  const posts: any[] = sug?.publicPosts || [];
  const execs: any[] = sug?.executives || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Tertiary Union Spectator"
        title="SUG Governance & Live Elections"
        subtitle="Watch real-time SUG election standings, inspect public union bulletins & connect with student leaders."
      />

      {isLoading ? (
        <DataTableSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                <Vote className="h-4 w-4 text-emerald-500" /> Live Elections ({elections.length})
              </h2>
              {elections.length === 0 ? (
                <EmptyState icon={Trophy} title="No active elections" description="SUG election standings appear live here when polls open." />
              ) : (
                elections.map((el: any) => (
                  <div key={el.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-extrabold text-sm">{el.title}</p>
                      <StatusBadge
                        status={el.status}
                        variant={el.status === "LIVE" ? "emerald" : "amber"}
                      />
                    </div>
                    {(el.candidates || []).length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {el.candidates.map((c: any) => (
                          <div key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-1.5">
                            <span className="font-bold">{c.student?.fullName || c.fullName || c.manifestoTitle || "Candidate"}</span>
                            <span className="font-mono font-extrabold text-indigo-600">{c.votesCount ?? c._count?.votes ?? 0} votes</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-indigo-500" /> Union Offices &amp; Executives ({execs.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {roles.map((r: any) => (
                  <StatusBadge key={r.id} status={r.title} variant="indigo" />
                ))}
              </div>
              {execs.slice(0, 6).map((ex: any) => (
                <div key={ex.id} className="rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 flex items-center justify-between">
                  <span className="font-bold">{ex.student?.fullName || ex.fullName}</span>
                  <span className="text-slate-500">{ex.role?.title || "Executive"}</span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                <Megaphone className="h-4 w-4 text-amber-500" /> SUG Public Bulletins ({posts.length})
              </h2>
              {posts.length === 0 ? (
                <p className="text-slate-400">No union bulletins published yet.</p>
              ) : (
                posts.slice(0, 6).map((p: any) => (
                  <div key={p.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                    <p className="font-bold">{p.title}</p>
                    <p className="mt-1 text-slate-500">{p.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

