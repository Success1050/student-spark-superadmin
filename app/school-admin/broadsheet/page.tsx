"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Printer,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, EmptyState } from "@/components/ui/DataState";
import { ReportCardPreviewModal } from "@/components/grading/ReportCardPreviewModal";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";
import { printReportCardHtml } from "@/lib/utils/report-card-html";
import { broadsheetPeriodLabel, buildBroadsheetHtml } from "@/lib/utils/broadsheet-html";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function SchoolAdminBroadsheetPage() {
  const searchParams = useSearchParams();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const schoolId = user?.schoolId || "";

  const [selectedClassId, setSelectedClassId] = useState(
    () => searchParams.get("classId") || "",
  );
  const [selectedTermId, setSelectedTermId] = useState("");
  const [rowSearch, setRowSearch] = useState("");
  const [standingFilter, setStandingFilter] = useState<
    "ALL" | "TOP_10" | "PASS" | "AT_RISK" | "UNPUBLISHED"
  >("ALL");
  const [remarkStudent, setRemarkStudent] = useState<any>(null);
  const [teacherRemark, setTeacherRemark] = useState("");
  const [principalRemark, setPrincipalRemark] = useState("");
  const [remarkTone, setRemarkTone] = useState<"ENCOURAGING" | "CONSTRUCTIVE" | "FORMAL">("ENCOURAGING");
  const [draftingAll, setDraftingAll] = useState(false);
  const [draftingSingle, setDraftingSingle] = useState(false);
  const [savingRemarks, setSavingRemarks] = useState(false);
  // Student whose report card is being loaded (shows a spinner on that row).
  const [loadingCardFor, setLoadingCardFor] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [reportCard, setReportCard] = useState<any>(null);

  const { data: hierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const { data: termsRes } = useQuery({
    queryKey: ["web", "school-admin", "terms", schoolId],
    queryFn: () => schoolAdminPortalApi.terms(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });

  const classes = hierarchy?.allClasses || [];
  const activeClassId = selectedClassId || classes[0]?.id || "";
  const allTerms = (termsRes?.sessions || []).flatMap((s: any) =>
    (s.terms || []).map((t: any) => ({ ...t, sessionName: s.name })),
  );

  const { data: sheet, isLoading, refetch } = useQuery({
    queryKey: ["web", "school-admin", "broadsheet", activeClassId, selectedTermId],
    queryFn: () => schoolAdminPortalApi.broadsheet(activeClassId, selectedTermId || undefined),
    enabled: Boolean(activeClassId),
  });

  const isTertiary = Boolean(
    entitlements?.isTertiary ??
      isTertiaryInstitution(sheet?.school?.institutionType || user?.institutionType),
  );
  const students: any[] = sheet?.rows || sheet?.students || [];
  const filteredStudents = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return students.filter((st: any) => {
      if (standingFilter === "TOP_10" && (!st.overallPosition || st.overallPosition > 10)) return false;
      if (standingFilter === "PASS" && (st.overallAverage ?? 0) < 40) return false;
      if (standingFilter === "AT_RISK" && (st.overallAverage ?? 0) >= 40) return false;
      if (standingFilter === "UNPUBLISHED" && st.published) return false;
      if (!q) return true;
      return (
        (st.fullName || "").toLowerCase().includes(q) ||
        (st.matricOrAdmissionNo || "").toLowerCase().includes(q)
      );
    });
  }, [students, rowSearch, standingFilter]);
  const subjects = sheet?.subjects || [];
  const stats = sheet?.stats || {};
  const isPublished = Boolean(stats.allPublished) || (stats.publishedCount ?? 0) > 0;

  const handlePublishToggle = async (publish: boolean) => {
    if (!activeClassId || publishing) return;
    setPublishing(true);
    const toastId = toast.loading(publish ? "Publishing class report cards..." : "Unpublishing class results...");
    try {
      await schoolAdminPortalApi.publishClassResults(activeClassId, {
        termId: sheet?.term?.id,
        published: publish,
      });
      toast.success(publish ? "Class report cards published!" : "Class results unpublished.", { id: toastId });
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err), { id: toastId });
    } finally {
      setPublishing(false);
    }
  };

  const handleDraftAllRemarks = async () => {
    if (!activeClassId || draftingAll) return;
    setDraftingAll(true);
    const toastId = toast.loading("Drafting AI teacher & principal remarks for this class...");
    try {
      const res = await schoolAdminPortalApi.draftAllRemarks(activeClassId, {
        termId: sheet?.term?.id,
        overwriteExisting: false,
        tone: remarkTone,
      });
      if (res?.updatedCount === 0) {
        toast.info(
          "All graded students already have remarks. Click any student's Remarks button to regenerate with AI.",
          { id: toastId },
        );
      } else {
        toast.success(
          res?.message || "AI drafted teacher & principal remarks for the class!",
          { id: toastId },
        );
      }
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err), { id: toastId });
    } finally {
      setDraftingAll(false);
    }
  };

  const sessionName: string = sheet?.term?.sessionName || "";
  const termName: string = sheet?.term?.name || "";
  // Closed term: results stay viewable/exportable, but remarks and publishing are locked.
  const termClosed = Boolean(
    sheet?.term?.isClosed ||
      allTerms.find((t: { id: string; isClosed?: boolean }) => t.id === (selectedTermId || sheet?.term?.id))?.isClosed,
  );
  const periodLabel = broadsheetPeriodLabel(sessionName, termName);
  const fileBase = [sheet?.schoolClass?.name || "class", sessionName.replace(/\//g, "-"), termName]
    .filter(Boolean)
    .join(" ")
    .trim();

  const handleExportPdf = () => {
    if (!sheet) return;
    printReportCardHtml(
      buildBroadsheetHtml({
        school: { name: sheet.school?.name || "School", logoUrl: sheet.school?.logoUrl },
        className: sheet.schoolClass?.name || "Class",
        sessionName,
        termName,
        isTertiary,
        subjects,
        students,
      }),
    );
  };

  const handleExportXlsx = async () => {
    const rows = students.map((st: any) => {
      const row: Record<string, any> = {
        Pos: st.overallOrdinal || st.overallPosition || "—",
        Name: st.fullName,
        ID: st.matricOrAdmissionNo,
      };
      subjects.forEach((sub: any) => {
        const sc = st.subjectScores?.[sub.id];
        row[sub.courseCode] = sc ? `${sc.totalScore} (${sc.letterGrade})` : "—";
      });
      row["Total"] = st.totalScore;
      row["Avg (%)"] = st.overallAverage;
      if (isTertiary) row["GPA"] = st.gpa;
      row["Standing"] = st.standing;
      return row;
    });
    // Title rows: school, class, and the session/term the results are for.
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([
      [sheet?.school?.name || "School"],
      [`Class: ${sheet?.schoolClass?.name || ""}`],
      [`Session: ${sessionName || "—"}`, `${isTertiary ? "Semester" : "Term"}: ${termName || "—"}`],
      [],
    ]);
    XLSX.utils.sheet_add_json(ws, rows, { origin: "A5" });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Broadsheet");
    XLSX.writeFile(wb, `${fileBase} broadsheet.xlsx`);
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Master Terminal Broadsheet"
        title="Class Broadsheet & Results Publishing"
        subtitle={
          periodLabel
            ? `Showing results for ${periodLabel}${sheet?.schoolClass?.name ? ` · ${sheet.schoolClass.name}` : ""}. Download as Excel or PDF, or publish report cards.`
            : "See every student's scores, add remarks, download as Excel or PDF, and publish report cards."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDraftAllRemarks}
              disabled={draftingAll || !activeClassId || termClosed}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 active:scale-[0.98] dark:bg-indigo-950/30 dark:hover:bg-indigo-950/60 px-3.5 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {draftingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {draftingAll ? "Drafting AI Remarks..." : "AI Remarks (All)"}
            </button>
            <button
              type="button"
              onClick={() => void handleExportXlsx()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 active:scale-[0.98] transition"
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={!sheet || students.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Printer className="h-3.5 w-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => handlePublishToggle(!isPublished)}
              disabled={publishing || !activeClassId || termClosed}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition active:scale-[0.98] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                isPublished ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {publishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {publishing
                ? isPublished
                  ? "Unpublishing..."
                  : "Publishing..."
                : isPublished
                  ? "Unpublish Results"
                  : "Publish Report Cards"}
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap gap-3 text-xs">
          <select
            value={activeClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            {classes.map((c: any) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={selectedTermId}
            onChange={(e) => setSelectedTermId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            <option value="">Active Term ({sheet?.term?.name || "Current"})</option>
            {allTerms.map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.sessionName} · {t.name}
                {t.isClosed ? " (Closed)" : ""}
              </option>
            ))}
          </select>
        </div>
      </PortalPageHeader>

      {termClosed && <ClosedTermBanner termName={termName} sessionName={sessionName} isAdmin />}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="Students" value={stats.totalStudents ?? students.length} icon={Users} accent="indigo" />
        <KpiCard title="Class Average" value={`${Number(stats.classAverage ?? 0).toFixed(1)}%`} icon={FileSpreadsheet} accent="cyan" />
        <KpiCard title="Pass Rate" value={`${Number(stats.passRate ?? 0).toFixed(1)}%`} icon={CheckCircle2} accent="emerald" />
        <KpiCard title="Published Cards" value={`${stats.publishedCount ?? 0} / ${students.length}`} icon={Printer} accent="amber" />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={rowSearch}
            onChange={(e) => setRowSearch(e.target.value)}
            placeholder="Filter students in class by name or ID..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "TOP_10", "PASS", "AT_RISK", "UNPUBLISHED"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStandingFilter(f)}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                standingFilter === f
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {f === "ALL" ? "All Students" : f.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-6"><DataTableSkeleton rows={6} /></div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-8"><EmptyState icon={FileSpreadsheet} title="No broadsheet rows" description="Select a class with enrolled students or adjust your search/filter." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-3">Pos</th>
                  <th className="p-3">Student</th>
                  {subjects.map((sub: any) => (
                    <th key={sub.id} className="p-3 font-mono">{sub.courseCode}</th>
                  ))}
                  <th className="p-3">Avg</th>
                  {isTertiary && <th className="p-3">GPA</th>}
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.map((st: any) => (
                  <tr key={st.studentId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-extrabold text-indigo-600">{st.overallOrdinal || "—"}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar avatarUrl={st.avatarUrl} name={st.fullName} size="sm" />
                        <div>
                          <p className="font-bold">{st.fullName}</p>
                          <p className="font-mono text-[10px] text-slate-400">{st.matricOrAdmissionNo}</p>
                        </div>
                      </div>
                    </td>
                    {subjects.map((sub: any) => {
                      const sc = st.subjectScores?.[sub.id];
                      return (
                        <td key={sub.id} className="p-3 font-mono">
                          {sc ? `${sc.totalScore} (${sc.letterGrade})` : "—"}
                        </td>
                      );
                    })}
                    <td className="p-3 font-bold">{Number(st.overallAverage ?? 0).toFixed(1)}%</td>
                    {isTertiary && (
                      <td className="p-3 font-mono">{Number(st.gpa ?? 0).toFixed(2)}</td>
                    )}
                    <td className="p-3">
                      <StatusBadge status={st.published ? "PUBLISHED" : "DRAFT"} variant={st.published ? "emerald" : "amber"} />
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRemarkStudent(st);
                            setTeacherRemark(st.teacherRemark || "");
                            setPrincipalRemark(st.principalRemark || "");
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          {termClosed ? "View Remarks" : "Remarks"}
                        </button>
                        <button
                          type="button"
                          disabled={loadingCardFor !== null}
                          onClick={async () => {
                            if (loadingCardFor) return;
                            setLoadingCardFor(st.studentId);
                            try {
                              const rc = await schoolAdminPortalApi.studentReportCard(activeClassId, st.studentId, sheet?.term?.id);
                              setReportCard(rc);
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            } finally {
                              setLoadingCardFor(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2 py-1 text-[11px] font-bold text-indigo-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {loadingCardFor === st.studentId ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" /> Opening...
                            </>
                          ) : (
                            "Report Card"
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Remarks Editor Modal */}
      <ModalDialog open={Boolean(remarkStudent)} onClose={() => setRemarkStudent(null)} title={`Remarks · ${remarkStudent?.fullName || ""}`}>
        <div className="space-y-3 text-xs">
          {termClosed && <ClosedTermBanner termName={termName} sessionName={sessionName} isAdmin />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(["ENCOURAGING", "CONSTRUCTIVE", "FORMAL"] as const).map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => setRemarkTone(tone)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    remarkTone === tone
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {tone.charAt(0) + tone.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={draftingSingle || termClosed}
              onClick={async () => {
                if (!remarkStudent || draftingSingle || termClosed) return;
                setDraftingSingle(true);
                try {
                  const res = await schoolAdminPortalApi.draftStudentRemarks(activeClassId, remarkStudent.studentId, {
                    termId: sheet?.term?.id,
                    tone: remarkTone,
                  });
                  setTeacherRemark(res?.teacherRemarkDraft ?? res?.teacherRemark ?? "");
                  setPrincipalRemark(res?.principalRemarkDraft ?? res?.principalRemark ?? "");
                  toast.success("AI drafted remarks!");
                } catch (err) {
                  toast.error(extractWebApiError(err));
                } finally {
                  setDraftingSingle(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 active:scale-[0.98] dark:bg-indigo-950/50 dark:hover:bg-indigo-950/80 px-3 py-2 font-bold text-indigo-600 dark:text-indigo-300 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {draftingSingle ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {draftingSingle ? "Drafting..." : "Draft with AI"}
            </button>
          </div>
          <div>
            <label className="font-bold">Form Teacher Remark</label>
            <textarea rows={3} readOnly={termClosed} value={teacherRemark} onChange={(e) => setTeacherRemark(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
          </div>
          <div>
            <label className="font-bold">Principal / Dean Remark</label>
            <textarea rows={3} readOnly={termClosed} value={principalRemark} onChange={(e) => setPrincipalRemark(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
          </div>
          <button
            type="button"
            disabled={savingRemarks || termClosed}
            onClick={async () => {
              if (!remarkStudent || savingRemarks || termClosed) return;
              setSavingRemarks(true);
              try {
                await schoolAdminPortalApi.updateStudentRemarks(activeClassId, remarkStudent.studentId, {
                  termId: sheet?.term?.id,
                  teacherRemark,
                  principalRemark,
                });
                setRemarkStudent(null);
                toast.success("Remarks saved!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              } finally {
                setSavingRemarks(false);
              }
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] py-2.5 font-bold text-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {savingRemarks && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {savingRemarks ? "Saving Remarks..." : "Save Remarks"}
          </button>
        </div>
      </ModalDialog>

      {/* Printable Official Report Card Modal (Live A4 Preview & Isolated PDF Print) */}
      <ReportCardPreviewModal
        reportCard={reportCard}
        onClose={() => setReportCard(null)}
      />
    </div>
  );
}
