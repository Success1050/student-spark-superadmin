"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  Building2,
  Layers,
  Plus,
  Trash2,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function SchoolAdminHierarchyPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const isTertiary = isTertiaryInstitution(user?.institutionType);
  const [tab, setTab] = useState<"UNITS" | "DEPARTMENTS" | "CLASSES" | "SUBJECTS">("CLASSES");

  const [modal, setModal] = useState<null | "UNIT" | "DEPT" | "CLASS" | "SUBJECT">(null);
  const [unitName, setUnitName] = useState("");
  const [unitCode, setUnitCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptUnitId, setDeptUnitId] = useState("");
  const [className, setClassName] = useState("");
  const [classLevel, setClassLevel] = useState("");
  const [classDeptId, setClassDeptId] = useState("");
  const [subName, setSubName] = useState("");
  const [subCode, setSubCode] = useState("");
  const [subClassId, setSubClassId] = useState("");
  const [subCredits, setSubCredits] = useState("2");
  const [saving, setSaving] = useState(false);

  const { data: hierarchy, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const units = hierarchy?.academicUnits || [];
  const depts = [
    ...units.flatMap((u: any) => u.departments || []),
    ...(hierarchy?.unassignedDepartments || []),
  ];
  const classes = hierarchy?.allClasses || [];
  const subjects = hierarchy?.allSubjects || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId || !modal) return;
    setSaving(true);
    try {
      if (modal === "UNIT") {
        await schoolAdminPortalApi.createUnit(schoolId, {
          name: unitName.trim(),
          code: unitCode.trim().toUpperCase(),
        });
        setUnitName("");
        setUnitCode("");
      } else if (modal === "DEPT") {
        await schoolAdminPortalApi.createDepartment(schoolId, {
          name: deptName.trim(),
          code: deptCode.trim().toUpperCase(),
          unitId: deptUnitId || undefined,
        });
        setDeptName("");
        setDeptCode("");
      } else if (modal === "CLASS") {
        await schoolAdminPortalApi.createClass(schoolId, {
          name: className.trim(),
          levelCode: classLevel.trim() || undefined,
          departmentId: classDeptId || undefined,
        });
        setClassName("");
        setClassLevel("");
      } else if (modal === "SUBJECT") {
        await schoolAdminPortalApi.createSubject(schoolId, {
          name: subName.trim(),
          courseCode: subCode.trim().toUpperCase(),
          classId: subClassId,
          creditUnits: Number(subCredits) || 2,
        });
        setSubName("");
        setSubCode("");
      }
      toast.success("Hierarchy item created!");
      setModal(null);
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (type: "UNIT" | "DEPT" | "CLASS" | "SUBJECT", id: string) => {
    try {
      if (type === "UNIT") await schoolAdminPortalApi.deleteUnit(schoolId, id);
      if (type === "DEPT") await schoolAdminPortalApi.deleteDepartment(schoolId, id);
      if (type === "CLASS") await schoolAdminPortalApi.deleteClass(schoolId, id);
      if (type === "SUBJECT") await schoolAdminPortalApi.deleteSubject(schoolId, id);
      toast.success("Removed");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Academic Structure Builder"
        title={isTertiary ? "Faculties, Departments, Levels & Courses" : "Sections, Departments, Classes & Subjects"}
        subtitle={
          isTertiary
            ? "Configure faculties, departments, academic levels, invite codes, and credit-unit courses."
            : "Configure school sections (Primary / JSS / SSS), streams, class arms, invite codes, and subjects."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModal("UNIT")}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" /> Unit
            </button>
            <button
              type="button"
              onClick={() => setModal("DEPT")}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" /> Department
            </button>
            <button
              type="button"
              onClick={() => setModal("CLASS")}
              className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" /> Class / Level
            </button>
            <button
              type="button"
              onClick={() => setModal("SUBJECT")}
              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" /> Subject
            </button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "UNITS" as const, label: `Academic Units (${units.length})`, icon: Building2 },
          { id: "DEPARTMENTS" as const, label: `Departments (${depts.length})`, icon: Layers },
          { id: "CLASSES" as const, label: `Classes / Levels (${classes.length})`, icon: Layers },
          { id: "SUBJECTS" as const, label: `Subjects / Courses (${subjects.length})`, icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <DataTableSkeleton rows={5} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {tab === "UNITS" &&
            (units.length === 0 ? (
              <div className="col-span-full">
                <EmptyState icon={Building2} title="No academic units yet" description="Add a Faculty, College, or School Section." />
              </div>
            ) : (
              units.map((u: any) => (
                <div key={u.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <StatusBadge status={u.code} variant="indigo" />
                      <h3 className="mt-2 text-sm font-bold">{u.name}</h3>
                    </div>
                    <button type="button" onClick={() => handleDelete("UNIT", u.id)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-slate-500">{u.departments?.length ?? 0} departments linked</p>
                </div>
              ))
            ))}

          {tab === "DEPARTMENTS" &&
            depts.map((d: any) => (
              <div key={d.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <StatusBadge status={d.code} variant="emerald" />
                    <h3 className="mt-2 text-sm font-bold">{d.name}</h3>
                  </div>
                  <button type="button" onClick={() => handleDelete("DEPT", d.id)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-slate-500">{d.classes?.length ?? 0} classes · {d.subjects?.length ?? 0} subjects</p>
              </div>
            ))}

          {tab === "CLASSES" &&
            classes.map((c: any) => (
              <div key={c.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <Link href={`/school-admin/classes/${c.id}`} className="text-sm font-extrabold hover:text-indigo-600">
                      {c.name}
                    </Link>
                    <p className="text-[11px] text-slate-400">{c.department?.name || "General"}</p>
                  </div>
                  <button type="button" onClick={() => handleDelete("CLASS", c.id)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5">
                    Code: {c.inviteCode}
                  </span>
                  <span className="text-slate-500">{c._count?.studentProfiles ?? 0} students</span>
                </div>
              </div>
            ))}

          {tab === "SUBJECTS" &&
            subjects.map((sub: any) => (
              <div key={sub.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-2 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <StatusBadge status={sub.courseCode} variant="indigo" />
                    <h3 className="mt-2 text-sm font-bold">{sub.name}</h3>
                  </div>
                  <button type="button" onClick={() => handleDelete("SUBJECT", sub.id)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-slate-500">
                  {sub.schoolClass?.name || "All"} {isTertiary ? `· ${sub.creditUnits ?? 2} units ` : ""}· Min Att {sub.minAttendancePercent}%
                </p>
              </div>
            ))}
        </div>
      )}

      <ModalDialog
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={
          modal === "UNIT"
            ? isTertiary ? "Create Faculty / College" : "Create School Section"
            : modal === "DEPT"
              ? "Create Department"
              : modal === "CLASS"
                ? isTertiary ? "Create Academic Level" : "Create Class & Arm"
                : isTertiary ? "Create Course" : "Create Subject"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {modal === "UNIT" && (
            <>
              <input required value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder={isTertiary ? "Faculty Name (e.g. Faculty of Science)" : "Section Name (e.g. Senior Secondary Section)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input required value={unitCode} onChange={(e) => setUnitCode(e.target.value.toUpperCase())} placeholder={isTertiary ? "Code (e.g. FOS)" : "Code (e.g. SSS)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase" />
            </>
          )}
          {modal === "DEPT" && (
            <>
              <input required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder={isTertiary ? "Department Name (e.g. Computer Science)" : "Department / Stream (e.g. Science)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input required value={deptCode} onChange={(e) => setDeptCode(e.target.value.toUpperCase())} placeholder={isTertiary ? "Code (e.g. CSC)" : "Code (e.g. SCI)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase" />
              <select value={deptUnitId} onChange={(e) => setDeptUnitId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                <option value="">{isTertiary ? "No Parent Faculty" : "No Parent Section"}</option>
                {units.map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </>
          )}
          {modal === "CLASS" && (
            <>
              <input required value={className} onChange={(e) => setClassName(e.target.value)} placeholder={isTertiary ? "Level Name (e.g. 200 Level)" : "Class Name (e.g. JSS 1A or Primary 4A)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input value={classLevel} onChange={(e) => setClassLevel(e.target.value)} placeholder={isTertiary ? "Level Code (e.g. 200L)" : "Class Code (e.g. JSS1)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <select value={classDeptId} onChange={(e) => setClassDeptId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                <option value="">General Curriculum</option>
                {depts.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </>
          )}
          {modal === "SUBJECT" && (
            <>
              <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder={isTertiary ? "Course Title (e.g. Data Structures)" : "Subject Name (e.g. Mathematics)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input required value={subCode} onChange={(e) => setSubCode(e.target.value.toUpperCase())} placeholder={isTertiary ? "Course Code (e.g. CSC201)" : "Subject Code (e.g. MTH)"} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase" />
              <select required value={subClassId} onChange={(e) => setSubClassId(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                <option value="">{isTertiary ? "Select Target Level *" : "Select Target Class *"}</option>
                {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {isTertiary && (
                <input type="number" min={1} max={10} value={subCredits} onChange={(e) => setSubCredits(e.target.value)} placeholder="Credit Units (e.g. 3)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              )}
            </>
          )}
          <button type="submit" disabled={saving} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
            {saving ? "Saving..." : "Create Item"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
