"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";

export default function SchoolAdminGradingSettingsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const { data: cfgRes, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "grading-config", schoolId],
    queryFn: () => schoolAdminPortalApi.gradingConfig(schoolId),
    enabled: Boolean(schoolId),
  });

  const isTertiary = Boolean(
    cfgRes?.school?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [caMode, setCaMode] = useState<"CA_POOL_SCALED" | "DIRECT_SUM">("CA_POOL_SCALED");
  const [caWeight, setCaWeight] = useState("40");
  const [examWeight, setExamWeight] = useState("60");
  const [gpaScaleMax, setGpaScaleMax] = useState("5.0");
  const [components, setComponents] = useState<any[]>([]);
  const [gradeScale, setGradeScale] = useState<any[]>([]);
  const [traitsEnabled, setTraitsEnabled] = useState(true);
  const [traitsScaleMode, setTraitsScaleMode] = useState<"1_TO_5" | "A_TO_E">("1_TO_5");
  const [showChart, setShowChart] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [overrideSubjects, setOverrideSubjects] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const cfg = cfgRes?.config;
    if (!cfg) return;
    setCaMode(cfg.caMode || "CA_POOL_SCALED");
    setCaWeight(String(cfg.caWeightTotal ?? 40));
    setExamWeight(String(cfg.examWeightTotal ?? 60));
    setGpaScaleMax(String(cfg.gpaScaleMax ?? 5.0));
    setComponents(cfg.components || []);
    setGradeScale(cfg.gradeScale || []);
    setTraitsEnabled(cfg.traitsConfig?.enabled ?? true);
    setTraitsScaleMode(cfg.traitsConfig?.scaleMode || "1_TO_5");
    setShowChart(cfg.reportCardMeta?.showPerformanceChart ?? true);
    setShowWatermark(cfg.reportCardMeta?.showLogoWatermark ?? true);
  }, [cfgRes]);

  const applyPreset = (preset: "SEC_40_60" | "PRI_40_60" | "UNI_30_70" | "POLY_30_70") => {
    if (preset === "SEC_40_60") {
      setCaMode("CA_POOL_SCALED");
      setCaWeight("40");
      setExamWeight("60");
      setGpaScaleMax("4.0");
      setComponents([
        { key: "ca1", label: "1st CA Test", maxScore: 20, role: "CA", isOptional: false },
        { key: "ca2", label: "2nd CA Test", maxScore: 10, role: "CA", isOptional: true },
        { key: "ca3", label: "Homework / 3rd CA", maxScore: 10, role: "CA", isOptional: true },
        { key: "exam", label: "Terminal Exam", maxScore: 60, role: "EXAM", isOptional: false },
      ]);
    } else if (preset === "PRI_40_60") {
      setCaMode("CA_POOL_SCALED");
      setCaWeight("40");
      setExamWeight("60");
      setGpaScaleMax("4.0");
      setComponents([
        { key: "ca1", label: "Classwork & Homework", maxScore: 20, role: "CA", isOptional: false },
        { key: "ca2", label: "Mid-Term Test", maxScore: 20, role: "CA", isOptional: true },
        { key: "exam", label: "Terminal Exam", maxScore: 60, role: "EXAM", isOptional: false },
      ]);
    } else if (preset === "POLY_30_70") {
      setCaMode("CA_POOL_SCALED");
      setCaWeight("30");
      setExamWeight("70");
      setGpaScaleMax("4.0");
      setComponents([
        { key: "ca1", label: "Quiz / Continuous Assessment", maxScore: 30, role: "CA", isOptional: false },
        { key: "exam", label: "Semester Examination", maxScore: 70, role: "EXAM", isOptional: false },
      ]);
    } else {
      setCaMode("CA_POOL_SCALED");
      setCaWeight("30");
      setExamWeight("70");
      setGpaScaleMax("5.0");
      setComponents([
        { key: "ca1", label: "Quiz / Continuous Assessment", maxScore: 30, role: "CA", isOptional: false },
        { key: "exam", label: "Semester Examination", maxScore: 70, role: "EXAM", isOptional: false },
      ]);
    }
    toast.info("Preset applied. Click Save Config to persist.");
  };

  const handleSave = async () => {
    if (!schoolId) return;
    setSaving(true);
    try {
      await schoolAdminPortalApi.updateGradingConfig(schoolId, {
        caMode,
        caWeightTotal: Number(caWeight),
        examWeightTotal: Number(examWeight),
        gpaScaleMax: Number(gpaScaleMax),
        components,
        gradeScale,
        overrideSubjects,
        traitsConfig: {
          ...(cfgRes?.config?.traitsConfig || {}),
          enabled: traitsEnabled,
          scaleMode: traitsScaleMode,
        },
        reportCardMeta: {
          ...(cfgRes?.config?.reportCardMeta || {}),
          showPerformanceChart: showChart,
          showLogoWatermark: showWatermark,
        },
      });
      toast.success("Grading & Report Card configuration saved!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) return <DataTableSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow={isTertiary ? "Assessment Rules & GPA Config" : "Assessment Rules & Behavioral Traits"}
        title="Grading & Report Card Configuration"
        subtitle={
          isTertiary
            ? "Set quiz/CA vs semester exam weights, credit GPA scale & grade boundaries."
            : "Set CA vs terminal exam weights, custom test slots, grade boundaries & behavioral traits."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {isTertiary ? (
              <>
                <button type="button" onClick={() => applyPreset("UNI_30_70")} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer">
                  University 30/70 (5.0 GPA)
                </button>
                <button type="button" onClick={() => applyPreset("POLY_30_70")} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer">
                  Polytechnic 30/70 (4.0 GPA)
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => applyPreset("SEC_40_60")} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer">
                  Secondary 40/60 Preset
                </button>
                <button type="button" onClick={() => applyPreset("PRI_40_60")} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer">
                  Nursery / Primary 40/60 Preset
                </button>
              </>
            )}
            <button type="button" disabled={saving} onClick={handleSave} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Config"}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-indigo-500" />
            CA & Exam Weights
          </h2>
          <div className={`grid grid-cols-2 gap-3 ${isTertiary ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
            <div>
              <label className="font-bold">Mode</label>
              <select value={caMode} onChange={(e) => setCaMode(e.target.value as any)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2">
                <option value="CA_POOL_SCALED">CA Pool Scaled</option>
                <option value="DIRECT_SUM">Direct Sum</option>
              </select>
            </div>
            <div>
              <label className="font-bold">CA Total (%)</label>
              <input type="number" value={caWeight} onChange={(e) => setCaWeight(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2" />
            </div>
            <div>
              <label className="font-bold">Exam Total (%)</label>
              <input type="number" value={examWeight} onChange={(e) => setExamWeight(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2" />
            </div>
            {isTertiary && (
              <div>
                <label className="font-bold">Max GPA Scale</label>
                <select value={gpaScaleMax} onChange={(e) => setGpaScaleMax(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2">
                  <option value="5.0">5.0 (University)</option>
                  <option value="4.0">4.0 (Polytechnic / College)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <h3 className="font-extrabold">Assessment Slots</h3>
            <button
              type="button"
              onClick={() =>
                setComponents((prev) => [
                  ...prev,
                  { key: `ca_${Date.now()}`, label: "New Assessment", maxScore: 10, role: "CA", isOptional: true },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 font-bold text-indigo-600 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Slot
            </button>
          </div>

          <div className="space-y-2">
            {components.map((comp, idx) => (
              <div key={comp.key || idx} className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-100 dark:border-slate-800 p-2.5">
                <input
                  value={comp.label}
                  onChange={(e) =>
                    setComponents((prev) => prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)))
                  }
                  className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5"
                />
                <input
                  type="number"
                  value={comp.maxScore}
                  onChange={(e) =>
                    setComponents((prev) => prev.map((c, i) => (i === idx ? { ...c, maxScore: Number(e.target.value) } : c)))
                  }
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5"
                />
                <select
                  value={comp.role || "CA"}
                  onChange={(e) =>
                    setComponents((prev) => prev.map((c, i) => (i === idx ? { ...c, role: e.target.value } : c)))
                  }
                  className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5"
                >
                  <option value="CA">CA</option>
                  <option value="EXAM">EXAM</option>
                </select>
                <button
                  type="button"
                  onClick={() => setComponents((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-extrabold">Grade Scale & Report Card Options</h2>
          <div className="max-h-64 overflow-y-auto space-y-2">
            {gradeScale.map((g, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-100 dark:border-slate-800 p-2">
                <input value={g.grade} onChange={(e) => setGradeScale((prev) => prev.map((x, i) => i === idx ? { ...x, grade: e.target.value } : x))} className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-bold text-center" />
                <input type="number" value={g.min} onChange={(e) => setGradeScale((prev) => prev.map((x, i) => i === idx ? { ...x, min: Number(e.target.value) } : x))} className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-center" />
                <input type="number" value={g.max} onChange={(e) => setGradeScale((prev) => prev.map((x, i) => i === idx ? { ...x, max: Number(e.target.value) } : x))} className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-center" />
                <input type="number" step="0.1" value={g.point} onChange={(e) => setGradeScale((prev) => prev.map((x, i) => i === idx ? { ...x, point: Number(e.target.value) } : x))} className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-center" />
                <input value={g.remark || ""} onChange={(e) => setGradeScale((prev) => prev.map((x, i) => i === idx ? { ...x, remark: e.target.value } : x))} placeholder="Remark" className="col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1" />
              </div>
            ))}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {!isTertiary && (
              <>
                <label className="flex items-center justify-between font-bold cursor-pointer">
                  <span>Enable Affective & Psychomotor Traits</span>
                  <input type="checkbox" checked={traitsEnabled} onChange={(e) => setTraitsEnabled(e.target.checked)} />
                </label>
                <div className="flex items-center justify-between">
                  <span className="font-bold">Trait Rating Scale</span>
                  <select value={traitsScaleMode} onChange={(e) => setTraitsScaleMode(e.target.value as any)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1">
                    <option value="1_TO_5">Numeric (1 – 5)</option>
                    <option value="A_TO_E">Alpha (A – E)</option>
                  </select>
                </div>
              </>
            )}
            <label className="flex items-center justify-between font-semibold cursor-pointer">
              <span>Show Performance Chart on Report Card</span>
              <input type="checkbox" checked={showChart} onChange={(e) => setShowChart(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between font-semibold cursor-pointer">
              <span>Show School Logo Watermark</span>
              <input type="checkbox" checked={showWatermark} onChange={(e) => setShowWatermark(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between font-bold text-indigo-600 cursor-pointer">
              <span>Apply Uniformly Across All Subjects</span>
              <input type="checkbox" checked={overrideSubjects} onChange={(e) => setOverrideSubjects(e.target.checked)} />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
