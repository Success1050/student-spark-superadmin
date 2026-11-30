"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Megaphone } from "lucide-react";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";

export default function SchoolFinanceBroadcastsPage() {
  const { data: broadcastsRes, isLoading } = useQuery({
    queryKey: ["web", "finance", "admin-broadcasts"],
    queryFn: () => schoolFinanceApi.adminBroadcasts(),
  });

  const broadcasts = broadcastsRes?.broadcasts || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-finance"
        eyebrow="Platform HQ Advisories"
        title="HQ Broadcasts & Policy Bulletins"
        subtitle="Official announcements, regulatory advisories, and SuperAdmin updates for institution leadership and bursary officers."
      />

      {isLoading ? (
        <DataTableSkeleton rows={4} />
      ) : broadcasts.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No HQ broadcasts right now"
          description="Official StudentSpark HQ notices for Bursars and School Admins will appear here."
        />
      ) : (
        <div className="space-y-3 text-xs">
          {broadcasts.map((b: any) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-2 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusBadge
                  status={b.priority || "NORMAL"}
                  variant={
                    b.priority === "URGENT"
                      ? "rose"
                      : b.priority === "IMPORTANT"
                        ? "amber"
                        : "indigo"
                  }
                />
                <span className="text-[11px] text-slate-400">
                  {b.createdAt ? new Date(b.createdAt).toLocaleString() : ""}
                </span>
              </div>
              <h3 className="text-sm font-extrabold">{b.title || b.subject}</h3>
              <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {b.body || b.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
