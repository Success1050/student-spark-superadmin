"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

interface AssessmentComponentConfig {
  key: string;
  label: string;
  maxScore: number;
  role?: "CA" | "EXAM";
  isOptional?: boolean;
}

interface GradeScaleBand {
  min: number;
  max: number;
  grade: string;
  point: number;
  remark?: string;
}

function inferRole(c: AssessmentComponentConfig): "CA" | "EXAM" {
  if (c.role === "CA" || c.role === "EXAM") return c.role;
  return `${c.key} ${c.label}`.toLowerCase().includes("exam") ? "EXAM" : "CA";
}

function resolveBandLocal(totalScore: number, gradeScale: GradeScaleBand[]): GradeScaleBand {
  const sorted = [...gradeScale].sort((a, b) => Number(b.min) - Number(a.min));
  return (
    sorted.find((b) => totalScore >= Number(b.min)) ??
    sorted[sorted.length - 1] ?? {
      min: 0,
      max: 39.99,
      grade: "F",
      point: 0,
    }
  );
}

function computeLiveTotalLocal(
  studentDraft: Record<string, string>,
  config: any,
  activeSlotKeys: Set<string>,
): number {
  let rawCaEarned = 0;
  let rawCaMax = 0;
  let rawExamEarned = 0;
  let rawExamMax = 0;
  let directSum = 0;

  for (const comp of config?.components || []) {
    const maxVal = Math.max(1, Number(comp.maxScore) || 100);
    const rawStr = (studentDraft[comp.key] ?? "").trim();
    const role = inferRole(comp);

    if (rawStr === "") {
      if (role === "CA") {
        const unusedGlobally = !activeSlotKeys.has(comp.key);
        if (comp.isOptional || unusedGlobally) continue;
        rawCaMax += maxVal;
      } else {
        rawExamMax += maxVal;
      }
      continue;
    }

    const num = Number(rawStr);
    const clamped = Number.isFinite(num) ? Math.max(0, Math.min(maxVal, num)) : 0;
    directSum += clamped;
    if (role === "CA") {
      rawCaEarned += clamped;
      rawCaMax += maxVal;
    } else {
      rawExamEarned += clamped;
      rawExamMax += maxVal;
    }
  }

  if (config?.caMode === "CA_POOL_SCALED") {
    const caWeight = Number(config.caWeightTotal ?? 40);
    const examWeight = Number(config.examWeightTotal ?? 60);
    const caScaled = rawCaMax > 0 ? (rawCaEarned / rawCaMax) * caWeight : 0;
    const examScaled = rawExamMax > 0 ? (rawExamEarned / rawExamMax) * examWeight : 0;
    return Math.round(Math.max(0, Math.min(100, caScaled + examScaled)) * 10) / 10;
  }

  return Math.round(Math.max(0, Math.min(100, directSum)) * 10) / 10;
}

function rebalanceComponentsToTarget(
  components: AssessmentComponentConfig[],
  targetCaWeight: number,
  targetExamWeight: number,
): AssessmentComponentConfig[] {
  const caIndices: number[] = [];
  const examIndices: number[] = [];
  components.forEach((comp, idx) => {
    if (inferRole(comp) === "EXAM") examIndices.push(idx);
    else caIndices.push(idx);
  });

  const next = components.map((c) => ({ ...c }));
  if (examIndices.length > 0) {
    next[examIndices[0]].maxScore = targetExamWeight;
    for (let i = 1; i < examIndices.length; i++) next[examIndices[i]].maxScore = 0;
  }

  if (caIndices.length > 0) {
    const currentCaSum = caIndices.reduce(
      (sum, idx) => sum + Math.max(0, Number(components[idx].maxScore) || 0),
      0,
    );
    let assigned = 0;
    caIndices.forEach((idx, pos) => {
      const share =
        pos === caIndices.length - 1
          ? Math.max(0, targetCaWeight - assigned)
          : currentCaSum > 0
            ? Math.round((Math.max(0, Number(components[idx].maxScore) || 0) / currentCaSum) * targetCaWeight)
            : Math.round(targetCaWeight / caIndices.length);
      const bounded = Math.max(0, Math.min(targetCaWeight - assigned, share));
      next[idx].maxScore = bounded;
      assigned += bounded;
    });
  }
  return next;
}

export default function TeacherGradebookPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isAdmin =
    String(user?.role || "").toUpperCase() === "SCHOOL_ADMIN" ||
    String(user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");

  // String drafts matching mobile (`""` = blank / null, never forced 0 on untouched slots)
  const [draftScores, setDraftScores] = useState<Record<string, Record<string, string>>>({});
  const [draftComments, setDraftComments] = useState<Record<string, string>>({});
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [cappedWarning, setCappedWarning] = useState<{
    studentId: string;
    compKey: string;
    label: string;
    maxScore: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  // CBT Import modal
  const [cbtModalOpen, setCbtModalOpen] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState("");
  const [targetComponentKey, setTargetComponentKey] = useState("ca1");

  // CA / Assessment Slots Configuration modal
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [editCaMode, setEditCaMode] = useState<"DIRECT_SUM" | "CA_POOL_SCALED">("CA_POOL_SCALED");
  const [editCaWeightTotal, setEditCaWeightTotal] = useState(40);
  const [editExamWeightTotal, setEditExamWeightTotal] = useState(60);
  const [editComponents, setEditComponents] = useState<AssessmentComponentConfig[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
  });

  const { data: rawCourses = [] } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
  });

  const courses = useMemo(() => {
    const direct = Array.isArray(rawCourses)
      ? rawCourses
      : Array.isArray((rawCourses as any)?.data)
        ? (rawCourses as any).data
        : [];
    if (direct.length > 0) return direct;
    const clsList = Array.isArray(rawClasses) ? rawClasses : [];
    return clsList.flatMap((cls: any) =>
      (cls.assignedSubjects || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        courseCode: s.courseCode,
        classId: cls.id,
        className: cls.name,
      })),
    );
  }, [rawCourses, rawClasses]);

  const classOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const cls of Array.isArray(rawClasses) ? rawClasses : []) {
      map.set(cls.id, { id: cls.id, name: cls.name });
    }
    for (const c of courses) {
      if (c.classId && !map.has(c.classId)) {
        map.set(c.classId, { id: c.classId, name: c.className || "Class" });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [rawClasses, courses]);

  const activeClassId =
    (selectedClassId && classOptions.some((c) => c.id === selectedClassId) && selectedClassId) ||
    classOptions[0]?.id ||
    "";

  const scopedCourses = useMemo(
    () =>
      activeClassId
        ? courses.filter((c: any) => !c.classId || c.classId === activeClassId)
        : courses,
    [courses, activeClassId],
  );

  const activeSubjectId =
    (selectedSubjectId &&
      scopedCourses.some((c: any) => c.id === selectedSubjectId) &&
      selectedSubjectId) ||
    scopedCourses[0]?.id ||
    courses[0]?.id ||
    "";

  const { data: gb, isLoading: gbLoading, refetch } = useQuery({
    queryKey: ["web", "teacher", "gradebook", activeSubjectId, selectedTermId],
    queryFn: () => teacherPortalApi.gradebook(activeSubjectId, selectedTermId || undefined),
    enabled: Boolean(activeSubjectId),
  });

  const hydrateDraftsFromGradebook = useCallback((data: any) => {
    if (!data) return;
    const comps: AssessmentComponentConfig[] = data.config?.components || [];
    const nextScores: Record<string, Record<string, string>> = {};
    const nextComments: Record<string, string> = {};

    for (const st of data.students || []) {
      const scoreMap: Record<string, string> = {};
      for (const comp of comps) {
        const val = st.scores?.[comp.key];
        scoreMap[comp.key] = val !== null && val !== undefined ? String(val) : "";
      }
      nextScores[st.studentId] = scoreMap;
      nextComments[st.studentId] = st.teacherComment || "";
    }

    setDraftScores(nextScores);
    setDraftComments(nextComments);
    setHasUnsavedChanges(false);
    setCappedWarning(null);
    setEditCaMode(data.config?.caMode || "CA_POOL_SCALED");
    setEditCaWeightTotal(data.config?.caWeightTotal ?? 40);
    setEditExamWeightTotal(data.config?.examWeightTotal ?? 60);
    setEditComponents((data.config?.components || []).map((c: any) => ({ ...c })));
    if ((data.availableCbts || []).length > 0) {
      setSelectedQuizId((prev) => prev || data.availableCbts[0].id);
    }
    const defaultCa =
      comps.find((c) => c.key === "ca2")?.key ||
      comps.find((c) => c.role !== "EXAM")?.key ||
      comps[0]?.key ||
      "ca1";
    setTargetComponentKey((prev) =>
      comps.some((c) => c.key === prev) ? prev : defaultCa,
    );
  }, []);

  useEffect(() => {
    if (gb && !hasUnsavedChanges) {
      hydrateDraftsFromGradebook(gb);
    }
  }, [gb, hasUnsavedChanges, hydrateDraftsFromGradebook]);

  useEffect(() => {
    if (!selectedTermId && gb?.term?.id) {
      setSelectedTermId(gb.term.id);
    }
  }, [gb?.term?.id, selectedTermId]);

  const components: AssessmentComponentConfig[] = gb?.config?.components || [
    { key: "ca1", label: "CA 1", maxScore: 20, role: "CA" },
    { key: "ca2", label: "CA 2", maxScore: 20, role: "CA" },
    { key: "exam", label: "Exam", maxScore: 60, role: "EXAM" },
  ];
  const gradeScale: GradeScaleBand[] = gb?.config?.gradeScale || [
    { min: 75, max: 100, grade: "A", point: 5 },
    { min: 65, max: 74.99, grade: "B", point: 4 },
    { min: 55, max: 64.99, grade: "C", point: 3 },
    { min: 45, max: 54.99, grade: "D", point: 2 },
    { min: 40, max: 44.99, grade: "E", point: 1 },
    { min: 0, max: 39.99, grade: "F", point: 0 },
  ];
  const students: any[] = gb?.students || [];
  const cbts: any[] = gb?.availableCbts || [];
  const terms: any[] = gb?.terms || [];

  // A closed term is final for everyone (admins reopen it from Sessions & Terms).
  const isTermClosed = Boolean(gb?.term?.isClosed);
  const isTermReadOnly = Boolean(
    gb &&
      (isTermClosed ||
        (!isAdmin && (gb.canEdit === false || (!gb.term?.isEnabled && !gb.term?.isCurrent)))),
  );

  const activeSlotKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const s of students) {
      const draft = draftScores[s.studentId] || {};
      for (const comp of components) {
        if ((draft[comp.key] ?? "").trim() !== "") keys.add(comp.key);
      }
    }
    return keys;
  }, [students, draftScores, components]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.fullName || "").toLowerCase().includes(q) ||
        String(s.matricOrAdmissionNo || "").toLowerCase().includes(q),
    );
  }, [students, searchQuery]);

  const handleScoreChange = (
    studentId: string,
    compKey: string,
    compLabel: string,
    maxScore: number,
    rawText: string,
  ) => {
    if (isTermReadOnly) return;
    const cleaned = rawText.replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    const sanitized =
      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;

    const num = Number(sanitized);
    let finalText = sanitized;
    if (sanitized !== "" && Number.isFinite(num) && num > maxScore) {
      finalText = String(maxScore);
      setCappedWarning({ studentId, compKey, label: compLabel, maxScore });
      toast.warning(`${compLabel} max mark is ${maxScore}. Value capped to ${maxScore}.`);
    } else if (
      cappedWarning &&
      cappedWarning.studentId === studentId &&
      cappedWarning.compKey === compKey
    ) {
      setCappedWarning(null);
    }

    setDraftScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [compKey]: finalText,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    if (!activeSubjectId || !students.length || isTermReadOnly) return;

    const entriesToSave = students
      .filter((st: any) => {
        if (st.hasSavedRecord) return true;
        const studentDraft = draftScores[st.studentId] || {};
        const hasAnyInput = components.some((c) => (studentDraft[c.key] ?? "").trim() !== "");
        const hasComment = (draftComments[st.studentId] ?? "").trim() !== "";
        return hasAnyInput || hasComment;
      })
      .map((st: any) => {
        const compMap: Record<string, number | null> = {};
        const studentDraft = draftScores[st.studentId] || {};
        for (const comp of components) {
          const raw = (studentDraft[comp.key] ?? "").trim();
          if (raw === "") {
            compMap[comp.key] = null;
          } else {
            const val = Number(raw);
            compMap[comp.key] = Number.isFinite(val)
              ? Math.max(0, Math.min(comp.maxScore, val))
              : 0;
          }
        }
        return {
          studentId: st.studentId,
          scores: compMap,
          teacherComment: draftComments[st.studentId] ?? "",
        };
      });

    if (entriesToSave.length === 0) {
      toast.error("Enter marks for at least one student before saving.");
      return;
    }

    setSaving(true);
    try {
      const updated = await teacherPortalApi.saveGrades(activeSubjectId, {
        termId: gb?.term?.id || selectedTermId || undefined,
        entries: entriesToSave,
      });
      hydrateDraftsFromGradebook(updated);
      toast.success(updated?.message || "Grades saved & positions calculated!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const editDirectSum = useMemo(
    () => editComponents.reduce((s, c) => s + (Number(c.maxScore) || 0), 0),
    [editComponents],
  );
  const isEditConfigValid =
    editCaWeightTotal + editExamWeightTotal === 100 && editDirectSum === 100;

  const handleSaveConfig = async () => {
    if (!activeSubjectId) return;
    if (!isEditConfigValid) {
      toast.error(
        `Weights must equal 100 (slots currently sum to ${editDirectSum}/100, CA+Exam = ${editCaWeightTotal + editExamWeightTotal}%).`,
      );
      return;
    }
    setSavingConfig(true);
    try {
      await teacherPortalApi.updateSubjectConfig(activeSubjectId, {
        caMode: editCaMode,
        caWeightTotal: editCaWeightTotal,
        examWeightTotal: editExamWeightTotal,
        components: editComponents,
      });
      setConfigModalOpen(false);
      setHasUnsavedChanges(false);
      toast.success("Assessment slots updated!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Continuous Assessment & Exam Scores"
        title={isTertiary ? "Course Gradebook" : "Subject Gradebook"}
        subtitle="Enter validated component scores (capped strictly to slot max), import CBT marks & auto-compute grades & positions."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              data-tour="gradebook-ca-slots"
              type="button"
              disabled={isTermReadOnly || !gb}
              onClick={() => setConfigModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {isTertiary ? "Quiz Slots" : "CA Slots"}
            </button>
            <button
              data-tour="gradebook-import-cbt"
              type="button"
              disabled={isTermReadOnly}
              onClick={() => setCbtModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/30 px-3.5 py-2 text-xs font-bold text-indigo-600 disabled:opacity-45 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" /> Import CBT Scores
            </button>
            <button
              data-tour="gradebook-save"
              type="button"
              disabled={saving || isTermReadOnly || !students.length}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save & Calculate"}
            </button>
          </div>
        }
      >
        <div data-tour="gradebook-filters" className="grid grid-cols-1 gap-3 md:grid-cols-12 text-xs">
          <div className="md:col-span-3">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              {isTertiary ? "Level / Cohort" : "Class"}
            </label>
            <select
              value={activeClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedSubjectId("");
                setHasUnsavedChanges(false);
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            >
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              {isTertiary ? "Course" : "Subject"}
            </label>
            <select
              value={activeSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                setHasUnsavedChanges(false);
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            >
              {scopedCourses.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} · {c.name} ({c.className})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block font-bold uppercase text-[10px] tracking-wider text-slate-400">
              {isTertiary ? "Academic Semester" : "Academic Term"}
            </label>
            <select
              value={selectedTermId || gb?.term?.id || ""}
              onChange={(e) => {
                setSelectedTermId(e.target.value);
                setHasUnsavedChanges(false);
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
            >
              {terms.length === 0 && gb?.term ? (
                <option value={gb.term.id}>
                  {gb.term.name} · {gb.term.sessionName}
                </option>
              ) : (
                terms.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.sessionName}
                    {t.isCurrent ? " (Current)" : ""}
                    {t.isClosed ? " · Closed" : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </PortalPageHeader>

      {isTermClosed && (
        <ClosedTermBanner termName={gb?.term?.name} sessionName={gb?.term?.sessionName} isAdmin={isAdmin} />
      )}

      {isTermReadOnly && !isTermClosed && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
          <Lock className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            {gb?.termLockReason ||
              "This academic term is closed or read-only. Scores cannot be modified unless unlocked by the School Admin."}
          </span>
        </div>
      )}

      {cappedWarning && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            {cappedWarning.label} max mark is {cappedWarning.maxScore}. Score automatically capped to{" "}
            {cappedWarning.maxScore}.
          </span>
          <button
            type="button"
            onClick={() => setCappedWarning(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          title="Students"
          value={gb?.stats?.totalStudents ?? students.length}
          icon={FileSpreadsheet}
          accent="indigo"
        />
        <KpiCard
          title="Graded"
          value={gb?.stats?.gradedCount ?? 0}
          icon={FileSpreadsheet}
          accent="emerald"
        />
        <KpiCard
          title="Class Avg"
          value={`${gb?.stats?.classAverage ?? 0}%`}
          icon={FileSpreadsheet}
          accent="cyan"
        />
        <KpiCard
          title="Highest Score"
          value={gb?.stats?.highestScore ?? 0}
          icon={FileSpreadsheet}
          accent="amber"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student name or ID..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/teacher/live-rankings"
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300"
          >
            <Trophy className="h-3.5 w-3.5" /> Live Standings
          </Link>
          {!isTertiary && (
            <Link
              href="/teacher/traits"
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50 dark:bg-indigo-950/30 px-3 py-1.5 font-bold text-indigo-700 dark:text-indigo-300"
            >
              <UserCheck className="h-3.5 w-3.5" /> Traits &amp; Remarks
            </Link>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div data-tour="gradebook-table" className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-3.5">Student</th>
                {components.map((c) => (
                  <th key={c.key} className="p-3.5">
                    {c.label} (/{c.maxScore})
                  </th>
                ))}
                <th className="p-3.5">Live Total</th>
                <th className="p-3.5">Grade</th>
                <th className="p-3.5">Pos</th>
                <th className="p-3.5">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {gbLoading ? (
                <tr>
                  <td colSpan={components.length + 5} className="p-10 text-center text-slate-400">
                    Loading score sheet...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={components.length + 5} className="p-10 text-center text-slate-400">
                    No students enrolled in this class yet.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st: any) => {
                  const rowDraft = draftScores[st.studentId] || {};
                  const hasAnyDraftInput = components.some(
                    (c) => (rowDraft[c.key] ?? "").trim() !== "",
                  );
                  const liveTotal = hasAnyDraftInput
                    ? computeLiveTotalLocal(rowDraft, { ...gb?.config, components }, activeSlotKeys)
                    : Number(st.totalScore ?? 0);
                  const liveBand = resolveBandLocal(liveTotal, gradeScale);
                  return (
                    <tr key={st.studentId}>
                      <td className="p-3.5">
                        <p className="font-bold">{st.fullName}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {st.matricOrAdmissionNo}
                        </p>
                      </td>
                      {components.map((c) => {
                        const val = rowDraft[c.key] ?? "";
                        const isCappedCell =
                          cappedWarning?.studentId === st.studentId &&
                          cappedWarning?.compKey === c.key;
                        return (
                          <td key={c.key} className="p-3.5">
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isTermReadOnly}
                              value={val}
                              placeholder="—"
                              onChange={(e) =>
                                handleScoreChange(
                                  st.studentId,
                                  c.key,
                                  c.label,
                                  Number(c.maxScore) || 100,
                                  e.target.value,
                                )
                              }
                              className={`w-20 rounded-lg border px-2.5 py-1.5 font-mono text-center transition-colors disabled:opacity-55 ${
                                isCappedCell
                                  ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40 ring-2 ring-amber-400/40"
                                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="p-3.5 font-extrabold text-slate-900 dark:text-white">
                        {hasAnyDraftInput || st.hasSavedRecord ? liveTotal : "—"}
                      </td>
                      <td className="p-3.5 font-bold text-indigo-600 dark:text-indigo-400">
                        {hasAnyDraftInput || st.hasSavedRecord
                          ? hasUnsavedChanges
                            ? liveBand.grade
                            : st.letterGrade || liveBand.grade
                          : "—"}
                      </td>
                      <td className="p-3.5 font-bold">{st.subjectOrdinal || "—"}</td>
                      <td className="p-3.5">
                        <input
                          type="text"
                          disabled={isTermReadOnly}
                          value={draftComments[st.studentId] ?? ""}
                          onChange={(e) => {
                            setDraftComments((prev) => ({
                              ...prev,
                              [st.studentId]: e.target.value,
                            }));
                            setHasUnsavedChanges(true);
                          }}
                          placeholder="Remark..."
                          className="w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CBT Import Modal */}
      <ModalDialog
        open={cbtModalOpen}
        onClose={() => setCbtModalOpen(false)}
        title="Import CBT Scores into Gradebook"
      >
        <div className="space-y-3 text-xs">
          <select
            value={selectedQuizId}
            onChange={(e) => setSelectedQuizId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          >
            <option value="">Select Completed CBT Quiz</option>
            {cbts.map((q: any) => (
              <option key={q.id} value={q.id}>
                {q.title} ({q.submissionCount} submissions)
              </option>
            ))}
          </select>
          <select
            value={targetComponentKey}
            onChange={(e) => setTargetComponentKey(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          >
            {components.map((c) => (
              <option key={c.key} value={c.key}>
                Target Column: {c.label} (/{c.maxScore})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              if (!selectedQuizId) {
                toast.error("Please select a CBT quiz first.");
                return;
              }
              try {
                const updated = await teacherPortalApi.importCbtScores(activeSubjectId, {
                  quizId: selectedQuizId,
                  targetComponentKey,
                  termId: gb?.term?.id || selectedTermId || undefined,
                });
                hydrateDraftsFromGradebook(updated);
                setCbtModalOpen(false);
                toast.success("CBT scores imported & calculated!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer"
          >
            Import Scores
          </button>
        </div>
      </ModalDialog>

      {/* Assessment Slots & Weights Modal */}
      <ModalDialog
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title={isTertiary ? "Configure Course Quiz & Exam Slots" : "Configure CA & Exam Slots"}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold">CA Total Weight (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editCaWeightTotal}
                onChange={(e) => {
                  const caW = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  const exW = 100 - caW;
                  setEditCaWeightTotal(caW);
                  setEditExamWeightTotal(exW);
                  setEditComponents((prev) => rebalanceComponentsToTarget(prev, caW, exW));
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Exam Total Weight (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={editExamWeightTotal}
                onChange={(e) => {
                  const exW = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  const caW = 100 - exW;
                  setEditExamWeightTotal(exW);
                  setEditCaWeightTotal(caW);
                  setEditComponents((prev) => rebalanceComponentsToTarget(prev, caW, exW));
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold">
                Slots (Sum: {editDirectSum}/100)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditComponents((prev) =>
                      rebalanceComponentsToTarget(prev, editCaWeightTotal, editExamWeightTotal),
                    )
                  }
                  className="rounded-lg border border-indigo-200 dark:border-indigo-700 px-2.5 py-1 font-bold text-indigo-600 cursor-pointer"
                >
                  Align to 100
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditComponents((prev) => [
                      ...prev,
                      {
                        key: `ca_${Date.now().toString(36).slice(-4)}`,
                        label: `CA ${prev.length + 1}`,
                        maxScore: 10,
                        role: "CA",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add Slot
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {editComponents.map((comp, idx) => (
                <div key={comp.key} className="grid grid-cols-12 items-center gap-2">
                  <input
                    value={comp.label}
                    onChange={(e) =>
                      setEditComponents((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)),
                      )
                    }
                    className="col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={comp.maxScore}
                    onChange={(e) =>
                      setEditComponents((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, maxScore: Math.max(0, Number(e.target.value) || 0) } : c,
                        ),
                      )
                    }
                    className="col-span-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-mono text-center"
                  />
                  <select
                    value={inferRole(comp)}
                    onChange={(e) =>
                      setEditComponents((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, role: e.target.value as "CA" | "EXAM" } : c,
                        ),
                      )
                    }
                    className="col-span-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2"
                  >
                    <option value="CA">CA</option>
                    <option value="EXAM">EXAM</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setEditComponents((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex justify-center text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              disabled={savingConfig}
              onClick={async () => {
                setSavingConfig(true);
                try {
                  await teacherPortalApi.updateSubjectConfig(activeSubjectId, {
                    resetToSchoolDefault: true,
                  });
                  setConfigModalOpen(false);
                  setHasUnsavedChanges(false);
                  toast.success("Reset to school default slots!");
                  await refetch();
                } catch (err) {
                  toast.error(extractWebApiError(err));
                } finally {
                  setSavingConfig(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset to School Default
            </button>

            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig()}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {savingConfig ? "Saving..." : "Save Slots"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
