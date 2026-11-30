"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  FileSearch,
  Library,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { pastQuestionsApi } from "@/lib/api/student-core.api";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";

export default function TeacherDepartmentalPqPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [scope, setScope] = useState<"MY_SCHOOL" | "ALL_UNIVERSITIES">("MY_SCHOOL");
  const [search, setSearch] = useState("");
  const [solvingId, setSolvingId] = useState<string | null>(null);
  const [solutions, setSolutions] = useState<Record<string, any>>({});

  // Upload form
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [departmentName, setDepartmentName] = useState("");
  const [levelCode, setLevelCode] = useState("200L");
  const [academicYear, setAcademicYear] = useState("2024/2025");
  const [semester, setSemester] = useState("First Semester");
  const [questionText, setQuestionText] = useState("");
  const [pqFile, setPqFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data: pqRes, isLoading, refetch } = useQuery({
    queryKey: ["web", "teacher", "dept-pq", scope, search],
    queryFn: () =>
      pastQuestionsApi.listDepartmental({
        schoolScope: scope,
        search: search.trim() || undefined,
      }),
    enabled: isTertiary,
  });

  if (!isTertiary) {
    return (
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Tertiary Institutions Only"
        title="Departmental Archive Unavailable"
        subtitle="The 10-Year Departmental Past Question Bank & Lecturer Verified AI Workings are exclusively active for tertiary institutions."
      />
    );
  }

  const items = pqRes?.items || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="10-Year Departmental Archive"
        title="Departmental Past Questions & Verification"
        subtitle="Upload departmental exam papers, inspect AI step-by-step workings, and stamp solutions as Lecturer Verified."
        actions={
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setScope("MY_SCHOOL")}
              className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer ${
                scope === "MY_SCHOOL"
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              }`}
            >
              My University / Poly
            </button>
            <button
              type="button"
              onClick={() => setScope("ALL_UNIVERSITIES")}
              className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer ${
                scope === "ALL_UNIVERSITIES"
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              }`}
            >
              All Universities
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!courseCode.trim() || !courseTitle.trim()) return;
            setUploading(true);
            try {
              let fileBase64: string | undefined;
              if (pqFile) {
                fileBase64 = await new Promise<string>((res, rej) => {
                  const r = new FileReader();
                  r.onload = () => {
                    const v = String(r.result || "");
                    res(v.includes(",") ? v.split(",")[1] : v);
                  };
                  r.onerror = rej;
                  r.readAsDataURL(pqFile);
                });
              }
              await pastQuestionsApi.uploadDepartmental({
                courseCode: courseCode.trim().toUpperCase(),
                courseTitle: courseTitle.trim(),
                departmentName: departmentName.trim() || undefined,
                levelCode,
                academicYear,
                semester,
                questionText: questionText.trim() || undefined,
                fileBase64,
                fileName: pqFile?.name,
              });
              setCourseCode("");
              setCourseTitle("");
              setQuestionText("");
              setPqFile(null);
              toast.success("Past paper archived!");
              await refetch();
            } catch (err) {
              toast.error(extractWebApiError(err));
            } finally {
              setUploading(false);
            }
          }}
          className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit"
        >
          <h2 className="text-sm font-extrabold flex items-center gap-1.5">
            <Upload className="h-4 w-4 text-indigo-500" /> Archive Past Paper
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <input required value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="Code (e.g. CSC 201)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input value={levelCode} onChange={(e) => setLevelCode(e.target.value)} placeholder="Level (e.g. 200L)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <input required value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} placeholder="Course Title *" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <div className="grid grid-cols-2 gap-2">
            <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="Session (e.g. 2024/2025)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="Semester" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <input value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} placeholder="Department (optional)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <textarea rows={4} value={questionText} onChange={(e) => setQuestionText(e.target.value)} placeholder="Paste exam questions or upload PDF/image below..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
          <input type="file" accept="application/pdf,image/*" onChange={(e) => setPqFile(e.target.files?.[0] || null)} className="block w-full text-slate-500" />
          <button type="submit" disabled={uploading} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer disabled:opacity-50">
            {uploading ? "Archiving..." : "Upload Past Paper"}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          <div className="relative">
            <FileSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter archive by course code, title, or year..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2.5"
            />
          </div>

          {isLoading ? (
            <DataTableSkeleton rows={4} />
          ) : items.length === 0 ? (
            <EmptyState icon={Library} title="No departmental past papers yet" description="Upload a departmental exam paper on the left to start building your archive." />
          ) : (
            items.map((pq: any) => {
              const sol = solutions[pq.id] || pq.aiSolution;
              return (
                <div key={pq.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 font-mono font-extrabold text-indigo-600">
                          {pq.courseCode}
                        </span>
                        <h3 className="text-sm font-extrabold">{pq.courseTitle}</h3>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {pq.academicYear} · {pq.semester} · {pq.levelCode || "All Levels"}
                        {pq.departmentName ? ` · ${pq.departmentName}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {pq.isLecturerVerified ? (
                        <StatusBadge status="Lecturer Verified" variant="emerald" />
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await teacherPortalApi.verifyDeptPq(pq.id);
                              toast.success("Marked as Lecturer Verified!");
                              await queryClient.invalidateQueries({ queryKey: ["web", "teacher", "dept-pq"] });
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Verify Solution
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={solvingId === pq.id}
                        onClick={async () => {
                          setSolvingId(pq.id);
                          try {
                            const res = await pastQuestionsApi.solveDepartmental(pq.id, false);
                            setSolutions((prev) => ({
                              ...prev,
                              [pq.id]: res.solution || res,
                            }));
                            toast.success("AI step-by-step workings ready!");
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          } finally {
                            setSolvingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {solvingId === pq.id ? "Solving..." : "AI Solve"}
                      </button>
                    </div>
                  </div>
                  {pq.questionText && (
                    <p className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {pq.questionText}
                    </p>
                  )}
                  {sol && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-1">
                      <p className="font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Step-by-Step Solution
                      </p>
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                        {typeof sol === "string"
                          ? sol
                          : sol.solutionMarkdown || sol.summary || JSON.stringify(sol, null, 2)}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

