"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton } from "@/components/ui/DataState";

export default function SchoolAdminPromotionsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [tab, setTab] = useState<"CLASSES" | "HISTORY">("CLASSES");

  const { data: overview, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "promotions", schoolId],
    queryFn: () => schoolAdminPortalApi.promotionsOverview(schoolId),
    enabled: Boolean(schoolId),
  });

  const { data: batches = [], refetch: refetchBatches } = useQuery({
    queryKey: ["web", "school-admin", "promotion-batches"],
    queryFn: () => schoolAdminPortalApi.promotionBatches(),
    enabled: tab === "HISTORY",
  });

  const classes = overview?.classes || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Year-End Progression & Rollover"
        title="Smart Class Promotions & Rollover"
        subtitle="Promote eligible classes top-down, execute school-wide session rollover, or undo recent batches within 24 hours."
        actions={
          <button
            type="button"
            onClick={async () => {
              try {
                await schoolAdminPortalApi.executeSchoolRollover({});
                toast.success("School-wide top-down rollover executed!");
                await refetch();
                await refetchBatches();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <ArrowUpRight className="h-4 w-4" /> 1-Click School Rollover
          </button>
        }
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("CLASSES")}
          className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "CLASSES" ? "bg-indigo-600 text-white" : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          Classes ({classes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("HISTORY")}
          className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "HISTORY" ? "bg-indigo-600 text-white" : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          Rollover Batch History
        </button>
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : tab === "CLASSES" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {classes.map((c: any) => (
            <div key={c.classId || c.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-extrabold">{c.className || c.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    Next Target:{" "}
                    <strong>
                      {c.existingTargetClass?.name ||
                        c.suggestedNextClassName ||
                        c.targetClassName ||
                        (c.isGraduatingClass ? "Graduating Alumni" : "Auto-Next")}
                    </strong>
                  </p>
                </div>
                <StatusBadge status={`${c.studentCount ?? c.studentsCount ?? 0} students`} variant="indigo" />
              </div>
              <div className="flex gap-3 text-[11px] text-slate-500">
                <span>Promote: <strong className="text-emerald-600">{c.summary?.promotedCount ?? c.promotedCount ?? 0}</strong></span>
                <span>Trial: <strong className="text-amber-600">{c.summary?.onTrialCount ?? c.trialCount ?? 0}</strong></span>
                <span>Repeat: <strong className="text-rose-600">{c.summary?.repeatCount ?? c.repeatCount ?? 0}</strong></span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await schoolAdminPortalApi.executeClassPromotion({
                      classId: c.classId || c.id,
                      targetClassId: c.existingTargetClass?.id || c.targetClassId || undefined,
                      targetClassName: c.suggestedNextClassName || c.targetClassName || undefined,
                    });
                    toast.success(`Promoted ${c.className || c.name}!`);
                    await refetch();
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  }
                }}
                className="w-full rounded-xl bg-emerald-600 py-2 font-bold text-white cursor-pointer"
              >
                Execute Class Promotion
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          {batches.map((b: any) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div>
                <p className="font-bold text-sm">
                  {b.fromSessionName || "Session"} → {b.toSessionName || "Next"}
                </p>
                <p className="text-slate-500">
                  Processed: {b.processedCount ?? 0} · Promoted: {b.promotedCount ?? 0} · Graduated: {b.graduatedCount ?? 0}
                </p>
              </div>
              {b.canUndo && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await schoolAdminPortalApi.undoPromotionBatch(b.id);
                      toast.success("Batch rolled back!");
                      await refetchBatches();
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Undo Batch
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
