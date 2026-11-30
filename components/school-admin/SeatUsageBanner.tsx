"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Users } from "lucide-react";
import { schoolAdminPortalApi, type SchoolSeatUsage } from "@/lib/api/school-admin.api";

export const seatUsageQueryKey = (schoolId?: string | null) =>
  ["web", "school-admin", "seats", schoolId] as const;

export function useSchoolSeatUsage(schoolId?: string | null) {
  return useQuery<SchoolSeatUsage>({
    queryKey: seatUsageQueryKey(schoolId),
    queryFn: () => schoolAdminPortalApi.seatUsage(schoolId!),
    enabled: Boolean(schoolId),
    staleTime: 15_000,
  });
}

/**
 * Displays plan seat usage (e.g. "Students: 96 of 100 seats used") with amber/red warnings
 * matching the mobile app's SeatUsageBanner. Returns null if the institution has no capped plan.
 */
export function SeatUsageBanner({
  schoolId,
  kind,
}: {
  schoolId?: string | null;
  kind: "students" | "staff";
}) {
  const { data } = useSchoolSeatUsage(schoolId);
  const bucket = data?.[kind];
  if (!data || !bucket || bucket.limit === null) return null;

  const pct = bucket.limit > 0 ? bucket.used / bucket.limit : 1;
  const full = bucket.used >= bucket.limit;
  const close = !full && pct >= 0.9;
  const noun = kind === "students" ? "Students" : "Staff";

  const toneClasses = full
    ? {
        box: "border-rose-500/40 bg-rose-500/10",
        icon: "text-rose-600 dark:text-rose-400",
        fill: "bg-rose-600",
        hint: "text-rose-700 dark:text-rose-300",
      }
    : close
      ? {
          box: "border-amber-500/40 bg-amber-500/10",
          icon: "text-amber-600 dark:text-amber-400",
          fill: "bg-amber-500",
          hint: "text-amber-700 dark:text-amber-300",
        }
      : {
          box: "border-indigo-500/35 bg-indigo-500/5",
          icon: "text-indigo-600 dark:text-indigo-400",
          fill: "bg-indigo-600",
          hint: "text-indigo-700 dark:text-indigo-300",
        };

  const hint = full
    ? data.enforced
      ? `All seats are in use. Remove an inactive ${
          kind === "students" ? "student" : "staff member"
        } or ask StudentSpark to upgrade your plan to add more.`
      : "All seats are in use. New members will be blocked once billing starts."
    : close
      ? `Only ${bucket.left?.toLocaleString()} seat${bucket.left === 1 ? "" : "s"} left on your ${
          data.planName || "plan"
        }.`
      : null;

  return (
    <div className={`rounded-2xl border p-4 text-xs ${toneClasses.box}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          {full ? (
            <AlertCircle className={`h-4 w-4 shrink-0 ${toneClasses.icon}`} />
          ) : (
            <Users className={`h-4 w-4 shrink-0 ${toneClasses.icon}`} />
          )}
          <span>
            {noun}: {bucket.used.toLocaleString()} of {bucket.limit.toLocaleString()} seats used
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {!data.enforced && (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              Free Launch
            </span>
          )}
          {data.planName && (
            <span className="rounded-full bg-white/80 dark:bg-slate-900/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {data.planName}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all ${toneClasses.fill}`}
          style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }}
        />
      </div>

      {hint && <p className={`mt-2 font-semibold ${toneClasses.hint}`}>{hint}</p>}
    </div>
  );
}
