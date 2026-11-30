"use client";

import React, { useMemo, useState } from "react";
import { CheckSquare, Loader2, PlusCircle, Search, Shield, ShieldCheck, Square } from "lucide-react";

const TEACHER_SUBJECT_PRESETS = [
  "Mathematics",
  "English Studies",
  "Biology",
  "Physics",
  "Chemistry",
  "Civic Education",
  "Economics",
  "Government",
  "Literature-in-English",
  "Basic Science & Tech",
  "Numeracy",
  "Literacy & Phonics",
];

const LECTURER_SUBJECT_PRESETS = [
  "Computer Programming I",
  "General Mathematics I",
  "Applied Electricity",
  "Use of English",
];

export interface AssignmentTerminology {
  unitLabel?: string;
  departmentLabel: string;
  levelLabel: string;
  courseLabel: string;
  educatorLabel: string;
}

export function StaffAssignmentFields({
  allClasses,
  allSubjects,
  terminology,
  isTertiary = false,
  formClassIds,
  onChangeFormClassIds,
  handlesAllSubjects,
  onChangeHandlesAllSubjects,
  assignedClassIds,
  onChangeAssignedClassIds,
  assignedSubjectIds,
  onChangeAssignedSubjectIds,
  selectedDepartmentId,
  quickSubjectName,
  onChangeQuickSubjectName,
  quickSubjectClassId,
  onChangeQuickSubjectClassId,
  creatingQuickSubject = false,
  onQuickCreateSubject,
}: {
  allClasses: any[];
  allSubjects: any[];
  terminology: AssignmentTerminology;
  isTertiary?: boolean;
  formClassIds: string[];
  onChangeFormClassIds: React.Dispatch<React.SetStateAction<string[]>>;
  handlesAllSubjects: boolean;
  onChangeHandlesAllSubjects: (value: boolean) => void;
  assignedClassIds: string[];
  onChangeAssignedClassIds: React.Dispatch<React.SetStateAction<string[]>>;
  assignedSubjectIds: string[];
  onChangeAssignedSubjectIds: React.Dispatch<React.SetStateAction<string[]>>;
  selectedDepartmentId?: string;
  quickSubjectName?: string;
  onChangeQuickSubjectName?: (value: string) => void;
  quickSubjectClassId?: string;
  onChangeQuickSubjectClassId?: (classId: string) => void;
  creatingQuickSubject?: boolean;
  onQuickCreateSubject?: (presetName?: string) => void | Promise<void>;
}) {
  const [filterQuery, setFilterQuery] = useState("");
  const [subjectGroupView, setSubjectGroupView] = useState<"BY_SUBJECT" | "BY_CLASS">(
    isTertiary ? "BY_CLASS" : "BY_SUBJECT",
  );
  const [deptScopeFilter, setDeptScopeFilter] = useState<"DEPT" | "ALL">("ALL");
  const [showQuickAdd, setShowQuickAdd] = useState(allSubjects.length === 0);

  const q = filterQuery.trim().toLowerCase();

  const filteredClasses = useMemo(() => {
    const base =
      isTertiary && selectedDepartmentId && deptScopeFilter === "DEPT"
        ? allClasses.filter((c) => c.departmentId === selectedDepartmentId)
        : allClasses;
    if (!q) return base;
    return base.filter(
      (c) =>
        (c.name || "").toLowerCase().includes(q) ||
        (c.levelCode || "").toLowerCase().includes(q),
    );
  }, [allClasses, q, isTertiary, selectedDepartmentId, deptScopeFilter]);

  const filteredSubjects = useMemo(() => {
    const base =
      isTertiary && selectedDepartmentId && deptScopeFilter === "DEPT"
        ? allSubjects.filter(
            (s) =>
              s.departmentId === selectedDepartmentId ||
              allClasses.find((c) => c.id === s.classId)?.departmentId === selectedDepartmentId,
          )
        : allSubjects;
    if (!q) return base;
    return base.filter((s) => {
      const clsName =
        s.schoolClass?.name ||
        allClasses.find((c) => c.id === s.classId)?.name ||
        "";
      return (
        (s.name || "").toLowerCase().includes(q) ||
        (s.courseCode || "").toLowerCase().includes(q) ||
        clsName.toLowerCase().includes(q)
      );
    });
  }, [allSubjects, allClasses, q, isTertiary, selectedDepartmentId, deptScopeFilter]);

  const subjectsGroupedByName = useMemo(() => {
    const groups = new Map<string, { title: string; items: any[] }>();
    filteredSubjects.forEach((s) => {
      const key = (s.name || "").trim().toLowerCase();
      const clsLabel =
        s.schoolClass?.name ||
        allClasses.find((c) => c.id === s.classId)?.name ||
        s.courseCode;
      if (!groups.has(key)) groups.set(key, { title: (s.name || "").trim(), items: [] });
      groups.get(key)!.items.push({ ...s, classLabel: clsLabel });
    });
    return Array.from(groups.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [filteredSubjects, allClasses]);

  const subjectsGroupedByClass = useMemo(() => {
    return allClasses
      .map((c) => ({
        classId: c.id,
        className:
          isTertiary && c.department?.code ? `${c.name} • ${c.department.code}` : c.name,
        subjects: filteredSubjects.filter((s) => s.classId === c.id),
      }))
      .filter((g) => g.subjects.length > 0);
  }, [allClasses, filteredSubjects, isTertiary]);

  const toggleId = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    id: string,
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleManySubjects = (ids: string[]) => {
    const allSelected = ids.length > 0 && ids.every((id) => assignedSubjectIds.includes(id));
    onChangeAssignedSubjectIds((prev) => {
      if (allSelected) return prev.filter((id) => !ids.includes(id));
      return Array.from(new Set([...prev, ...ids]));
    });
  };

  const levelPlural = isTertiary
    ? `${terminology.levelLabel}s`
    : terminology.levelLabel.includes("Class")
      ? "Classes & Arms"
      : `${terminology.levelLabel}s`;

  const presets = isTertiary ? LECTURER_SUBJECT_PRESETS : TEACHER_SUBJECT_PRESETS;

  return (
    <div className="space-y-4 text-xs">
      {(allClasses.length > 4 || allSubjects.length > 6) && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={`Filter ${levelPlural.toLowerCase()} or ${terminology.courseLabel.toLowerCase()}s...`}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2"
          />
        </div>
      )}

      {isTertiary ? (
        <div className="rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/30 p-3 space-y-1">
          <p className="font-bold text-sky-700 dark:text-sky-300">
            Course-Based Teaching & Attendance
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Select all courses handled by this lecturer (even across levels in their department). Lecture attendance & scoreboards automatically unlock for every assigned course.
          </p>
        </div>
      ) : (
        <>
          {/* 1. Form Teacher Role */}
          <div className="space-y-1.5">
            <p className="font-extrabold text-slate-800 dark:text-slate-100">
              Form Teacher (Takes Daily Attendance):
            </p>
            <p className="text-[11px] text-slate-500">
              Choose which class(es) this {terminology.educatorLabel.toLowerCase()} marks daily roll call and remarks for.
            </p>
            {filteredClasses.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {filteredClasses.map((c: any) => {
                  const isForm = formClassIds.includes(c.id);
                  return (
                    <button
                      key={`form-${c.id}`}
                      type="button"
                      onClick={() => toggleId(onChangeFormClassIds, c.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                        isForm
                          ? "bg-sky-600 text-white shadow-xs"
                          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-300"
                      }`}
                    >
                      {isForm ? <ShieldCheck className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5 text-sky-600" />}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">No matching classes found.</p>
            )}
          </div>

          {/* 2. Classes Assigned (Teaches In) + Handles All Subjects */}
          <div className="space-y-2 pt-1">
            <p className="font-extrabold text-slate-800 dark:text-slate-100">
              {terminology.levelLabel.includes("Class") ? "Classes" : `${terminology.levelLabel}s`} This {terminology.educatorLabel} Is Assigned To ({assignedClassIds.length}):
            </p>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 cursor-pointer">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  Teaches Every {terminology.courseLabel} in Their Class(es)
                </p>
                <p className="text-[11px] text-slate-500">
                  Turn ON for class teachers (Nursery/Primary) who teach all subjects. Leave OFF for subject teachers.
                </p>
              </div>
              <input
                type="checkbox"
                checked={handlesAllSubjects}
                onChange={(e) => onChangeHandlesAllSubjects(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
            </label>

            {filteredClasses.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {filteredClasses.map((c: any) => {
                  const checked = assignedClassIds.includes(c.id);
                  return (
                    <button
                      key={`cls-${c.id}`}
                      type="button"
                      onClick={() => toggleId(onChangeAssignedClassIds, c.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                        checked
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-300"
                      }`}
                    >
                      {checked ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5 text-slate-400" />}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {isTertiary && selectedDepartmentId && (
        <div className="flex gap-2">
          {(
            [
              { key: "DEPT", label: `${terminology.departmentLabel} Courses Only` },
              { key: "ALL", label: "All Campus Courses" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setDeptScopeFilter(opt.key)}
              className={`flex-1 rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${
                deptScopeFilter === opt.key
                  ? "bg-sky-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* 3. Specific Subjects / Courses Assignment */}
      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-extrabold text-slate-800 dark:text-slate-100">
            {!isTertiary && handlesAllSubjects
              ? `Extra ${terminology.courseLabel}s in Other Classes (${assignedSubjectIds.length}) — Optional`
              : isTertiary
                ? `Courses Handled Across Levels (${assignedSubjectIds.length})`
                : `${terminology.courseLabel}s & Classes They Teach (${assignedSubjectIds.length})`}
          </p>
          <div className="flex items-center gap-1.5">
            {filteredSubjects.length > 0 && (
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
                {(["BY_SUBJECT", "BY_CLASS"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSubjectGroupView(mode)}
                    className={`rounded-md px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                      subjectGroupView === mode
                        ? "bg-indigo-600 text-white"
                        : "text-slate-500"
                    }`}
                  >
                    {mode === "BY_SUBJECT" ? `By ${terminology.courseLabel}` : `By ${terminology.levelLabel}`}
                  </button>
                ))}
              </div>
            )}
            {onQuickCreateSubject && (
              <button
                type="button"
                onClick={() => setShowQuickAdd((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                {showQuickAdd ? "Hide Add" : `+ Add ${terminology.courseLabel}`}
              </button>
            )}
          </div>
        </div>

        {/* Inline Quick-Add Subject */}
        {showQuickAdd && onQuickCreateSubject && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={quickSubjectName || ""}
                onChange={(e) => onChangeQuickSubjectName?.(e.target.value)}
                placeholder={`New ${terminology.courseLabel.toLowerCase()} name (e.g. Further Mathematics)`}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
              {allClasses.length > 0 && (
                <select
                  value={quickSubjectClassId || ""}
                  onChange={(e) => onChangeQuickSubjectClassId?.(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                >
                  {allClasses.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={creatingQuickSubject}
                onClick={() => onQuickCreateSubject()}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {creatingQuickSubject && <Loader2 className="h-3 w-3 animate-spin" />}
                Create & Select
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onQuickCreateSubject(p)}
                  className="rounded-md border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 cursor-pointer"
                >
                  + {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Subject List */}
        <div className="max-h-72 overflow-y-auto space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-2.5">
          {filteredSubjects.length === 0 ? (
            <p className="text-center py-4 text-slate-400">
              No matching {terminology.courseLabel.toLowerCase()}s found. Use &ldquo;+ Add {terminology.courseLabel}&rdquo; above to create one.
            </p>
          ) : subjectGroupView === "BY_SUBJECT" ? (
            subjectsGroupedByName.map((grp) => {
              const groupIds = grp.items.map((i) => i.id);
              const allChecked = groupIds.every((id) => assignedSubjectIds.includes(id));
              return (
                <div key={grp.title} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-800 dark:text-slate-100">{grp.title}</span>
                    {grp.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => toggleManySubjects(groupIds)}
                        className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                      >
                        {allChecked ? "Unselect all arms" : `Select all (${grp.items.length})`}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.items.map((sub) => {
                      const active = assignedSubjectIds.includes(sub.id);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => toggleId(onChangeAssignedSubjectIds, sub.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                            active
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {sub.classLabel}
                          <span className="opacity-70 font-mono text-[10px]">({sub.courseCode})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          ) : (
            subjectsGroupedByClass.map((grp) => (
              <div key={grp.classId} className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-800 dark:text-slate-100">{grp.className}</span>
                  <button
                    type="button"
                    onClick={() => toggleManySubjects(grp.subjects.map((s) => s.id))}
                    className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Toggle all ({grp.subjects.length})
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {grp.subjects.map((sub: any) => {
                    const active = assignedSubjectIds.includes(sub.id);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => toggleId(onChangeAssignedSubjectIds, sub.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                          active
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <span className="font-mono text-[10px] opacity-80">{sub.courseCode}</span>
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
