"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";

type Decision = "PROMOTED" | "ON_TRIAL" | "REPEATED" | "GRADUATED";

export default function TeacherPromotionsPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [overrides, setOverrides] = useState<Record<string, Decision>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const {
    data: overview,
    isLoading,
    refetch: refetchOverview,
  } = useQuery({
    queryKey: ["web", "teacher", "promotions", schoolId],
    queryFn: () => teacherPortalApi.promotionsOverview(schoolId),
    enabled: Boolean(schoolId),
  });

  const classes: any[] = overview?.classes || [];
  const activeClassId =
    selectedClassId || classes[0]?.classId || classes[0]?.id || "";

  const {
    data: preview,
    isLoading: previewLoading,
    refetch: refetchPreview,
  } = useQuery({
    queryKey: ["web", "teacher", "promotion-preview", activeClassId, schoolId],
    queryFn: () => teacherPortalApi.promotionPreview(activeClassId, schoolId),
    enabled: Boolean(activeClassId),
  });

  const students: any[] = preview?.students || [];

  // Re-initialize overrides & teacher notes whenever class preview data loads
  useEffect(() => {
    if (!preview?.students) return;
    const initDec: Record<string, Decision> = {};
    const initNotes: Record<string, string> = {};
    for (const s of preview.students) {
      initDec[s.studentId] =
        s.suggestedDecision || s.autoDecision || "PROMOTED";
      if (s.teacherNote) initNotes[s.studentId] = s.teacherNote;
    }
    setOverrides(initDec);
    setNotes(initNotes);
  }, [activeClassId, preview]);

  const counts = useMemo(() => {
    let promoted = 0;
    let trial = 0;
    let repeat = 0;
    let graduated = 0;
    for (const s of students) {
      const dec: Decision =
        overrides[s.studentId] ||
        s.suggestedDecision ||
        s.autoDecision ||
        "PROMOTED";
      if (dec === "PROMOTED") promoted++;
      else if (dec === "ON_TRIAL") trial++;
      else if (dec === "REPEATED") repeat++;
      else if (dec === "GRADUATED") graduated++;
    }
    return { promoted, trial, repeat, graduated, total: students.length };
  }, [students, overrides]);

  const handleConfirmClass = async () => {
    if (!activeClassId) {
      toast.error("No class selected to confirm.");
      return;
    }
    setSubmitting(true);
    try {
      const exceptions = students
        .map((s) => {
          const autoDec: Decision = s.autoDecision || "PROMOTED";
          const picked: Decision =
            overrides[s.studentId] || s.suggestedDecision || autoDec;
          const note = (notes[s.studentId] ?? s.teacherNote ?? "").trim();
          if (picked === autoDec && !note) return null;
          return {
            studentId: s.studentId,
            decision: picked,
            note: note || undefined,
          };
        })
        .filter(Boolean) as Array<{
        studentId: string;
        decision: Decision;
        note?: string;
      }>;

      const res = await teacherPortalApi.confirmPromotionReview(
        activeClassId,
        {
          sessionId: preview?.session?.id || overview?.activeSession?.id,
          exceptions,
        },
        schoolId || undefined,
      );
      toast.success(
        `Confirmed ${preview?.sourceClass?.name || "class"} for Principal/Admin (${
          res?.exceptionsCount ?? exceptions.length
        } exception${(res?.exceptionsCount ?? exceptions.length) === 1 ? "" : "s"} noted)!`,
      );
      await queryClient.invalidateQueries({ queryKey: ["web", "teacher", "promotions"] });
      await queryClient.invalidateQueries({ queryKey: ["web", "teacher", "promotion-preview"] });
      await refetchOverview();
      await refetchPreview();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow={`Year-End Confirmation · ${
          overview?.activeSession?.name || preview?.session?.name || "Active Session"
        }`}
        title="1-Tap Class Promotion Review"
        subtitle={`Pass Mark >= ${
          preview?.passMarkPercent ?? overview?.passMarkPercent ?? 50
        }% · Students are auto-tagged from their term averages. Flag any trial or repeat exceptions and confirm your class list for Principal/Admin rollover.`}
      />

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No Assigned Classes for Promotion"
          description="Once you are assigned as Form or Class Teacher and term results exist, your classes appear here."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
            {classes.map((c: any) => {
              const cid = c.classId || c.id;
              const active = cid === activeClassId;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => {
                    setSelectedClassId(cid);
                    setOverrides({});
                    setNotes({});
                  }}
                  className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                    active
                      ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 shadow-xs"
                      : "border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 hover:border-indigo-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold">
                        {c.className || c.name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Target:{" "}
                        <strong>
                          {c.existingTargetClass?.name ||
                            c.suggestedNextClassName ||
                            (c.isGraduatingClass ? "Graduating Alumni" : "Auto-Next")}
                        </strong>
                      </p>
                    </div>
                    {c.teacherReview ? (
                      <StatusBadge
                        status={`Confirmed (${c.teacherReview.exceptionsCount ?? 0} exc.)`}
                        variant="emerald"
                      />
                    ) : (
                      <StatusBadge status="Pending Review" variant="amber" />
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
                    <span>
                      Students:{" "}
                      <strong>{c.studentCount ?? c.studentsCount ?? 0}</strong>
                    </span>
                    <span>
                      Promote:{" "}
                      <strong className="text-emerald-600">
                        {c.summary?.promotedCount ?? c.promotedCount ?? 0}
                      </strong>
                    </span>
                    <span>
                      Repeat:{" "}
                      <strong className="text-rose-600">
                        {c.summary?.repeatCount ?? c.repeatCount ?? 0}
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-500" />
                    {preview?.sourceClass?.name || "Selected Class"} Promotion Preview
                  </h2>
                  {preview?.teacherReview && (
                    <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      Confirmed by {preview.teacherReview.reviewedByName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Promote: <strong>{counts.promoted}</strong> · Trial:{" "}
                  <strong>{counts.trial}</strong> · Repeat:{" "}
                  <strong>{counts.repeat}</strong>
                  {counts.graduated > 0
                    ? ` · Graduating: ${counts.graduated}`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const reset: Record<string, Decision> = {};
                    for (const s of students) {
                      reset[s.studentId] = s.autoDecision || "PROMOTED";
                    }
                    setOverrides(reset);
                    setNotes({});
                    toast.info("Reset overrides to auto-calculated recommendations.");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Overrides
                </button>
                <button
                  type="button"
                  disabled={submitting || students.length === 0}
                  onClick={handleConfirmClass}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting
                    ? "Confirming..."
                    : `Confirm ${preview?.sourceClass?.name || "Class"} (${counts.total})`}
                </button>
              </div>
            </div>

            {previewLoading ? (
              <div className="p-4">
                <DataTableSkeleton rows={5} />
              </div>
            ) : students.length === 0 ? (
              <EmptyState
                icon={ArrowUpRight}
                title="No students in preview"
                description="Enroll students into this class to review promotion recommendations."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="p-3.5">Student</th>
                      <th className="p-3.5">Term Breakdown</th>
                      <th className="p-3.5">Annual Avg</th>
                      <th className="p-3.5">Recommendation</th>
                      <th className="p-3.5">Teacher Decision</th>
                      <th className="p-3.5">Exception Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map((st: any) => {
                      const decision: Decision =
                        overrides[st.studentId] ||
                        st.suggestedDecision ||
                        st.autoDecision ||
                        "PROMOTED";
                      const options: Decision[] = preview?.sourceClass
                        ?.isGraduatingClass
                        ? ["GRADUATED", "ON_TRIAL", "REPEATED"]
                        : ["PROMOTED", "ON_TRIAL", "REPEATED"];
                      const breakdown: Array<{
                        termId: string;
                        termName: string;
                        average: number;
                      }> = st.termBreakdown || [];

                      return (
                        <tr
                          key={st.studentId}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="p-3.5">
                            <p className="font-bold">{st.fullName}</p>
                            <p className="font-mono text-[11px] text-slate-400">
                              {st.loginId || st.matricOrAdmissionNo || "—"}
                            </p>
                            {Number(st.unpaidArrearsKobo || 0) > 0 && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                <AlertCircle className="h-3 w-3" /> ₦
                                {(Number(st.unpaidArrearsKobo) / 100).toLocaleString()}{" "}
                                arrears
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            {breakdown.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {breakdown.map((tb) => (
                                  <span
                                    key={tb.termId}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px]"
                                  >
                                    <span className="text-slate-500">
                                      {tb.termName}:
                                    </span>
                                    <strong className="text-indigo-600 dark:text-indigo-400">
                                      {Number(tb.average).toFixed(1)}%
                                    </strong>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-400 italic">
                                No term grades yet
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 font-extrabold">
                            {st.annualAverage !== null &&
                            st.annualAverage !== undefined
                              ? `${Number(st.annualAverage).toFixed(1)}%`
                              : "—"}
                          </td>
                          <td className="p-3.5">
                            <StatusBadge
                              status={st.autoDecision || "PROMOTED"}
                              variant={
                                st.autoDecision === "REPEATED"
                                  ? "rose"
                                  : st.autoDecision === "ON_TRIAL"
                                    ? "amber"
                                    : "emerald"
                              }
                            />
                          </td>
                          <td className="p-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              {options.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setOverrides((prev) => ({
                                      ...prev,
                                      [st.studentId]: opt,
                                    }))
                                  }
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                    decision === opt
                                      ? opt === "REPEATED"
                                        ? "bg-rose-600 text-white"
                                        : opt === "ON_TRIAL"
                                          ? "bg-amber-500 text-white"
                                          : "bg-emerald-600 text-white"
                                      : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                                  }`}
                                >
                                  {opt === "ON_TRIAL"
                                    ? "Trial"
                                    : opt === "REPEATED"
                                      ? "Repeat"
                                      : opt === "GRADUATED"
                                        ? "Graduate"
                                        : "Promote"}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <input
                              value={notes[st.studentId] ?? ""}
                              onChange={(e) =>
                                setNotes((prev) => ({
                                  ...prev,
                                  [st.studentId]: e.target.value,
                                }))
                              }
                              placeholder="Optional note for Principal..."
                              className="w-full min-w-[160px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
