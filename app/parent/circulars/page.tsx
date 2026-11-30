"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Printer } from "lucide-react";
import { parentPortalApi } from "@/lib/api/finance-parent.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function ParentCircularsPage() {
  const { data: circularsRes } = useQuery({
    queryKey: ["web", "parent", "circulars"],
    queryFn: () => parentPortalApi.circulars(),
  });

  const { data: appsRes } = useQuery({
    queryKey: ["web", "parent", "apps"],
    queryFn: () => parentPortalApi.myApplications(),
  });

  const circulars = circularsRes?.circulars || circularsRes?.items || [];
  const apps = appsRes?.applications || appsRes?.items || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/parent"
        eyebrow="School Communications & Admissions"
        title="Official Parent Circulars & Applications"
        subtitle="Read official school letters for your wards and track submitted school admission applications."
        actions={
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer">
            <Printer className="h-3.5 w-3.5" /> Print Circulars
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-amber-500" /> Official Circulars ({circulars.length})
          </h2>
          {circulars.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-slate-400">
              No school circulars posted right now.
            </div>
          ) : (
            circulars.map((c: any) => (
              <div key={c.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-2 shadow-xs">
                <div className="flex items-center justify-between">
                  <StatusBadge status={c.category || "NOTICE"} variant="amber" />
                  <span className="text-[11px] text-slate-400">{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ""}</span>
                </div>
                <h3 className="text-sm font-extrabold">{c.title}</h3>
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{c.body}</p>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-extrabold">My Admission Applications ({apps.length})</h2>
          {apps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-slate-400">
              No pending admission applications.
            </div>
          ) : (
            apps.map((a: any) => (
              <div key={a.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-sm">{a.school?.name || "School Application"}</p>
                  <StatusBadge status={a.status || "SUBMITTED"} variant={a.status === "ACCEPTED" ? "emerald" : "indigo"} />
                </div>
                <p className="text-slate-500">Applicant: {a.applicantName} · {a.desiredClass}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
