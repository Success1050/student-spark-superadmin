"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function TeacherCalendarPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const { data: cal } = useQuery({
    queryKey: ["web", "teacher", "calendar", schoolId],
    queryFn: () => schoolAdminPortalApi.calendar(schoolId),
    enabled: Boolean(schoolId),
  });

  const metrics = cal?.metrics;
  const term = cal?.selectedTerm;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="School Schedule & Holidays"
        title="Academic Calendar"
        subtitle={term ? `${term.sessionName} · ${term.name}` : "Current academic term dates and breaks"}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="Days School Opened" value={metrics?.daysSchoolOpened ?? 0} icon={CalendarDays} accent="indigo" />
        <KpiCard title="Projected Days" value={metrics?.projectedTotalSchoolDays ?? "—"} icon={CalendarDays} accent="emerald" />
        <KpiCard title="Vacation Date" value={metrics?.formattedVacationDate || "TBD"} icon={CalendarDays} accent="amber" />
        <KpiCard title="Next Resumption" value={metrics?.formattedResumptionDate || "TBD"} icon={CalendarDays} accent="cyan" />
      </div>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
        <h2 className="text-sm font-extrabold">Scheduled Holidays & Breaks</h2>
        {(cal?.events || []).length === 0 ? (
          <p className="text-slate-400">No breaks scheduled for this term.</p>
        ) : (
          (cal?.events || []).map((ev: any) => (
            <div key={ev.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-3">
              <div>
                <p className="font-bold">{ev.title}</p>
                <p className="text-[11px] text-slate-400">
                  {ev.startDate?.slice(0, 10)} → {ev.endDate?.slice(0, 10)}
                </p>
              </div>
              <StatusBadge status={ev.type} variant="indigo" />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
