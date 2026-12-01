"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Camera,
  CheckCircle2,
  CloudOff,
  Download,
  ExternalLink,
  FileSearch,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { pastQuestionsApi } from "@/lib/api/student-core.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { extractWebApiError } from "@/lib/api/web-client";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";
import { ModalDialog } from "@/components/ui/ModalDialog";

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
}

export default function PastQuestionsPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const userId = user?.id || "";
  const isIndependent = !user?.schoolId;
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const { badgeTextFor } = usePremiumStudyAccess();
  const [tab, setTab] = useState<"PREDICTOR" | "DEPARTMENTAL">("PREDICTOR");

  // PQ Scanner state
  const [scanTitle, setScanTitle] = useState("");
  const [scanSubject, setScanSubject] = useState("");
  const [scanYear, setScanYear] = useState("");
  const [scanFiles, setScanFiles] = useState<File[]>([]);
  const [scanning, setScanning] = useState(false);
  const [activePaperId, setActivePaperId] = useState<string | null>(null);
  const [freqSubject, setFreqSubject] = useState("");
  const [modelAnswers, setModelAnswers] = useState<Record<string, any>>({});
  const [selfMarks, setSelfMarks] = useState<Record<string, boolean>>({});
  const [solvingKey, setSolvingKey] = useState<string | null>(null);

  // Departmental PQ state
  const [deptSearch, setDeptSearch] = useState("");
  const [deptScope, setDeptScope] = useState<"MY_SCHOOL" | "ALL_UNIVERSITIES">(
    isIndependent ? "ALL_UNIVERSITIES" : "MY_SCHOOL",
  );
  useEffect(() => {
    if (isIndependent && deptScope === "MY_SCHOOL") {
      setDeptScope("ALL_UNIVERSITIES");
    }
  }, [isIndependent, deptScope]);
  const [deptCourseFilter, setDeptCourseFilter] = useState("");
  const [deptYearFilter, setDeptYearFilter] = useState("");
  const [uploadDeptOpen, setUploadDeptOpen] = useState(false);
  const [upCourseCode, setUpCourseCode] = useState("");
  const [upCourseTitle, setUpCourseTitle] = useState("");
  const [upYear, setUpYear] = useState(String(new Date().getFullYear()));
  const [upLevel, setUpLevel] = useState("");
  const [upSemester, setUpSemester] = useState("First");
  const [upQuestionText, setUpQuestionText] = useState("");
  const [upFile, setUpFile] = useState<File | null>(null);
  const [uploadingDept, setUploadingDept] = useState(false);
  const [viewingFileUrl, setViewingFileUrl] = useState<string | null>(null);
  const [offlineCache, setOfflineCache] = useState<{
    syncedAt: string | null;
    items: any[];
  }>({ syncedAt: null, items: [] });
  const [deptSolutions, setDeptSolutions] = useState<Record<string, any>>({});
  const [solvingDeptId, setSolvingDeptId] = useState<string | null>(null);

  useEffect(() => {
    void pastQuestionsApi.getOfflineBundle(userId).then(setOfflineCache);
  }, [userId]);

  const { data: papersRes, isLoading: papersLoading } = useQuery({
    queryKey: ["web", "pq", "papers"],
    queryFn: () => pastQuestionsApi.listPapers(),
    enabled: tab === "PREDICTOR",
  });

  const { data: freqRes } = useQuery({
    queryKey: ["web", "pq", "frequency", freqSubject],
    queryFn: () => pastQuestionsApi.frequency(freqSubject || undefined),
    enabled: tab === "PREDICTOR",
  });

  const { data: paperDetailRes } = useQuery({
    queryKey: ["web", "pq", "detail", activePaperId],
    queryFn: () => pastQuestionsApi.getPaper(activePaperId!),
    enabled: Boolean(activePaperId),
  });

  const { data: deptRes, isLoading: deptLoading } = useQuery({
    queryKey: [
      "web",
      "pq",
      "departmental",
      deptScope,
      deptSearch,
      deptCourseFilter,
      deptYearFilter,
    ],
    queryFn: () =>
      pastQuestionsApi.listDepartmental({
        schoolScope: deptScope,
        search: deptSearch || undefined,
        courseCode: deptCourseFilter || undefined,
        academicYear: deptYearFilter || undefined,
      }),
    enabled: tab === "DEPARTMENTAL",
  });

  const handleScanPq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scanFiles.length === 0) {
      toast.error("Select 1 to 6 photos of past question pages.");
      return;
    }
    setScanning(true);
    try {
      const images = await Promise.all(scanFiles.slice(0, 6).map(fileToBase64));
      const res = await pastQuestionsApi.scanPaper({
        images,
        title: scanTitle.trim() || undefined,
        subject: scanSubject.trim() || undefined,
        year: scanYear.trim() || undefined,
      });
      toast.success("Past question scanned & analyzed!");
      setScanFiles([]);
      setScanTitle("");
      await queryClient.invalidateQueries({ queryKey: ["web", "pq", "papers"] });
      if (res.paper?.id) setActivePaperId(res.paper.id);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setScanning(false);
    }
  };

  const handleGenerateModelAnswer = async (paperId: string, qKey: string) => {
    setSolvingKey(qKey);
    try {
      const res = await pastQuestionsApi.generateModelAnswer(paperId, qKey);
      if (res.answer) {
        setModelAnswers((prev) => ({ ...prev, [qKey]: res.answer }));
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSolvingKey(null);
    }
  };

  const handleSelfMark = async (paperId: string, qKey: string, correct: boolean) => {
    try {
      await pastQuestionsApi.selfMark(paperId, qKey, correct);
      setSelfMarks((prev) => ({ ...prev, [qKey]: correct }));
      toast.success(correct ? "Marked as Mastered!" : "Saved for more practice.");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleUploadDepartmental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upCourseCode.trim() || !upCourseTitle.trim() || !upYear.trim()) {
      toast.error("Course code, title and academic year are required.");
      return;
    }
    if (!upQuestionText.trim() && !upFile) {
      toast.error("Paste question text or attach a PDF/image file.");
      return;
    }
    setUploadingDept(true);
    try {
      let fileBase64: string | undefined;
      if (upFile) {
        fileBase64 = await fileToBase64(upFile);
      }
      await pastQuestionsApi.uploadDepartmental({
        courseCode: upCourseCode.trim().toUpperCase(),
        courseTitle: upCourseTitle.trim(),
        academicYear: upYear.trim(),
        levelCode: upLevel.trim() || undefined,
        semester: isTertiary ? upSemester : undefined,
        questionText: upQuestionText.trim() || undefined,
        fileBase64,
        fileName: upFile?.name,
      });
      toast.success("Past question uploaded to the bank!");
      setUploadDeptOpen(false);
      setUpCourseCode("");
      setUpCourseTitle("");
      setUpQuestionText("");
      setUpFile(null);
      await queryClient.invalidateQueries({ queryKey: ["web", "pq", "departmental"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setUploadingDept(false);
    }
  };

  const handleSyncOffline = async () => {
    try {
      const synced = await pastQuestionsApi.syncOfflineBundle(userId);
      setOfflineCache(synced);
      toast.success(`Synced ${synced.items.length} PQs for offline use!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const papers = papersRes?.papers || [];
  const activePaper = paperDetailRes?.paper;
  const deptItems =
    (deptRes?.items && deptRes.items.length > 0 ? deptRes.items : offlineCache.items) ||
    [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Past Questions &amp; AI Predictor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isIndependent
              ? "Scan past exam papers, view recurring high-probability topics, and practice public exam archives."
              : isTertiary
                ? "Scan past papers, view recurring high-probability topics, and solve 10-year departmental PQs."
                : "Scan past exam papers, view recurring high-probability topics, and practice school exam archives."}
          </p>
        </div>

        <div className="flex gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          <button
            type="button"
            onClick={() => setTab("PREDICTOR")}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === "PREDICTOR"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            PQ Scanner &amp; Predictor
          </button>
          <button
            type="button"
            onClick={() => setTab("DEPARTMENTAL")}
            className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === "DEPARTMENTAL"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {isIndependent
              ? "10-Yr Exam PQ Bank"
              : isTertiary
                ? "10-Yr Departmental PQs"
                : "10-Yr School PQ Bank"}
          </button>
        </div>
      </div>

      {tab === "PREDICTOR" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-5">
            {/* Scan Form */}
            <form
              onSubmit={handleScanPq}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Camera className="h-4 w-4 text-indigo-500" />
                Scan Past Question Pages (1–6 images)
              </div>
              <input
                value={scanTitle}
                onChange={(e) => setScanTitle(e.target.value)}
                placeholder="Paper title (e.g. CSC 201 2024 Exam)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={scanSubject}
                  onChange={(e) => setScanSubject(e.target.value)}
                  placeholder="Subject / Course"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <input
                  value={scanYear}
                  onChange={(e) => setScanYear(e.target.value)}
                  placeholder="Year (e.g. 2024)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                capture="environment"
                onChange={(e) =>
                  setScanFiles(Array.from(e.target.files || []).slice(0, 6))
                }
                className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-500/20 file:px-3 file:py-1.5 file:font-bold file:text-indigo-700 dark:file:text-indigo-300"
              />
              <button
                type="submit"
                disabled={scanning || scanFiles.length === 0}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {scanning ? "Extracting & Predicting..." : "Analyze Scanned Pages"}
              </button>
              {badgeTextFor("pq_scan") && (
                <div className="flex justify-end">
                  <PremiumLimitBadge text={badgeTextFor("pq_scan")!} />
                </div>
              )}
            </form>

            {/* Topic Frequency & Heatmap */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-sm">Hot Recurring Topics</p>
                <input
                  value={freqSubject}
                  onChange={(e) => setFreqSubject(e.target.value)}
                  placeholder="Filter subject..."
                  className="w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px]"
                />
              </div>
              {(freqRes?.topics || []).length === 0 ? (
                <p className="text-slate-400">
                  Scan past question papers to map recurring topic frequency across years.
                </p>
              ) : (
                <div className="space-y-3">
                  {freqRes.topics.slice(0, 6).map((t: any) => (
                    <div key={t.name} className="space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{t.name}</span>
                        <span className="text-indigo-600 dark:text-indigo-400">
                          {Math.round((t.share || 0) * 100)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                          style={{ width: `${Math.min(100, Math.max(8, (t.share || 0) * 100))}%` }}
                        />
                      </div>
                      {Array.isArray(freqRes?.years) && freqRes.years.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {freqRes.years.slice(-6).map((yr: string) => {
                            const hit = Boolean(t.byYear?.[yr] || t.years?.[yr]);
                            return (
                              <span
                                key={yr}
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                  hit
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400"
                                }`}
                              >
                                {yr}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Scanned Papers */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
              <p className="px-2 text-[11px] font-bold uppercase text-slate-400">
                Your Scanned Papers ({papers.length})
              </p>
              {papersLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">Loading...</p>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {papers.map((p: any) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePaperId(p.id)}
                      className={`w-full rounded-xl border p-3 text-left text-xs cursor-pointer ${
                        activePaperId === p.id
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                          : "border-slate-100 dark:border-slate-800"
                      }`}
                    >
                      <p className="font-bold">{p.title}</p>
                      <p className="text-slate-500">
                        {p.subject} · {p.year} · {p.questionCount} questions
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            {!activePaper ? (
              <div className="flex min-h-[300px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                <FileSearch className="h-10 w-10 text-indigo-400" />
                <p className="mt-3 text-sm font-bold">Select a Scanned Paper</p>
                <p className="mt-1 text-xs text-slate-500">
                  Generate AI Model Answers &amp; marking schemes for any question.
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold">{activePaper.title}</h2>
                  {badgeTextFor("model_answer") && (
                    <PremiumLimitBadge text={badgeTextFor("model_answer")!} />
                  )}
                </div>
                <div className="space-y-3">
                  {(activePaper.questions || []).map((q: any) => {
                    const ans = modelAnswers[q.key];
                    const marked = selfMarks[q.key];
                    return (
                      <div
                        key={q.key}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-bold text-indigo-600 dark:text-indigo-300">
                            Q{q.number} · {q.topic}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSelfMark(activePaper.id, q.key, true)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold cursor-pointer ${
                                marked === true
                                  ? "bg-emerald-600 text-white"
                                  : "border border-slate-200 dark:border-slate-700 text-emerald-600"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Got It
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSelfMark(activePaper.id, q.key, false)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold cursor-pointer ${
                                marked === false
                                  ? "bg-rose-600 text-white"
                                  : "border border-slate-200 dark:border-slate-700 text-rose-500"
                              }`}
                            >
                              <XCircle className="h-3.5 w-3.5" /> Missed
                            </button>
                            <button
                              type="button"
                              disabled={solvingKey === q.key}
                              onClick={() => void handleGenerateModelAnswer(activePaper.id, q.key)}
                              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {solvingKey === q.key ? "Solving..." : "AI Model Answer"}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm font-semibold">{q.text}</p>

                        {ans && (
                          <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-500/30 p-3.5 space-y-2">
                            <p className="font-bold text-emerald-700 dark:text-emerald-300">
                              Model Solution
                            </p>
                            <ol className="list-decimal pl-4 space-y-1">
                              {(ans.steps || []).map((st: string, i: number) => (
                                <li key={i}>{st}</li>
                              ))}
                            </ol>
                            <p className="font-bold">
                              Final Answer: {ans.finalAnswer}
                            </p>
                            {Array.isArray(ans.markingPoints) && ans.markingPoints.length > 0 && (
                              <div className="pt-1">
                                <p className="font-bold text-indigo-700 dark:text-indigo-300">
                                  Examiner Marking Scheme Points
                                </p>
                                <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                                  {ans.markingPoints.map((mp: string, i: number) => (
                                    <li key={i}>{mp}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {Array.isArray(ans.commonMistakes) && ans.commonMistakes.length > 0 && (
                              <div className="pt-1">
                                <p className="font-bold text-amber-700 dark:text-amber-300">
                                  Common Mistakes to Avoid
                                </p>
                                <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                                  {ans.commonMistakes.map((cm: string, i: number) => (
                                    <li key={i}>{cm}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 10-Year Departmental PQ Bank */
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <input
                  value={deptSearch}
                  onChange={(e) => setDeptSearch(e.target.value)}
                  placeholder={isTertiary ? "Search course code or topic..." : "Search subject or topic..."}
                  className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2"
                />
                <select
                  value={deptScope}
                  onChange={(e) => setDeptScope(e.target.value as any)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  {!isIndependent && <option value="MY_SCHOOL">My School</option>}
                  <option value="ALL_UNIVERSITIES">
                    {isIndependent
                      ? "All Public Exam Banks"
                      : isTertiary
                        ? "All Universities"
                        : "All Schools"}
                  </option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUploadDeptOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Upload PQ
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncOffline()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3.5 py-2 font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Sync Offline Bundle ({offlineCache.items.length})
                </button>
              </div>
            </div>

            {((deptRes?.coursesAvailable?.length ?? 0) > 0 ||
              (deptRes?.yearsAvailable?.length ?? 0) > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
                  Filters:
                </span>
                {(deptRes?.coursesAvailable || []).slice(0, 8).map((c: string) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDeptCourseFilter((prev) => (prev === c ? "" : c))}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      deptCourseFilter === c
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {c}
                  </button>
                ))}
                {(deptRes?.yearsAvailable || []).slice(0, 8).map((y: string) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setDeptYearFilter((prev) => (prev === y ? "" : y))}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      deptYearFilter === y
                        ? "bg-violet-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}
          </div>

          {deptLoading ? (
            <p className="py-10 text-center text-xs text-slate-400">
              Loading departmental past questions...
            </p>
          ) : deptItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              <CloudOff className="mx-auto h-8 w-8 text-slate-400 mb-2" />
              No departmental past questions match this filter yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {deptItems.map((pq: any) => {
                const sol = deptSolutions[pq.id] || pq.aiSolutionJson;
                return (
                  <div
                    key={pq.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-bold text-indigo-600 dark:text-indigo-300">
                          {pq.courseCode} · {pq.academicYear}
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold">{pq.courseTitle}</h3>
                        <p className="text-slate-500">
                          {[pq.departmentName, pq.levelCode, isTertiary ? pq.semester : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      {pq.isVerifiedByLecturer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </span>
                      )}
                    </div>

                    <p className="line-clamp-4 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {pq.questionText}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={solvingDeptId === pq.id}
                        onClick={async () => {
                          setSolvingDeptId(pq.id);
                          try {
                            const res = await pastQuestionsApi.solveDepartmental(pq.id, Boolean(sol));
                            setDeptSolutions((prev) => ({
                              ...prev,
                              [pq.id]: res.solution,
                            }));
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          } finally {
                            setSolvingDeptId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                      >
                        {sol ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                        {solvingDeptId === pq.id
                          ? "Solving..."
                          : sol
                            ? "Re-solve with AI"
                            : "Solve with AI"}
                      </button>

                      {pq.fileUrl && (
                        <button
                          type="button"
                          onClick={() => setViewingFileUrl(pq.fileUrl)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          View Paper
                        </button>
                      )}
                    </div>

                    {sol && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-1.5">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          AI Step-by-Step Solution
                        </p>
                        {(sol.steps || []).map((s: any, idx: number) => (
                          <p key={idx}>
                            <strong>{s.title || `Step ${idx + 1}`}:</strong>{" "}
                            {s.explanation}
                          </p>
                        ))}
                        {sol.finalAnswer && (
                          <p className="font-bold pt-1">Answer: {sol.finalAnswer}</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Upload Departmental PQ Modal */}
      <ModalDialog
        open={uploadDeptOpen}
        onClose={() => setUploadDeptOpen(false)}
        title="Upload Departmental Past Question"
        subtitle="Contribute a past question to your school or departmental bank."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleUploadDepartmental} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={upCourseCode}
              onChange={(e) => setUpCourseCode(e.target.value)}
              placeholder={isTertiary ? "Course Code (e.g. CSC 201)" : "Subject (e.g. PHYSICS)"}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 uppercase"
            />
            <input
              required
              value={upYear}
              onChange={(e) => setUpYear(e.target.value)}
              placeholder="Year (e.g. 2024)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <input
            required
            value={upCourseTitle}
            onChange={(e) => setUpCourseTitle(e.target.value)}
            placeholder="Course / Paper Title"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={upLevel}
              onChange={(e) => setUpLevel(e.target.value)}
              placeholder={isTertiary ? "Level (e.g. 200L)" : "Class (e.g. SS 3)"}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            {isTertiary && (
              <select
                value={upSemester}
                onChange={(e) => setUpSemester(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="First">First Semester</option>
                <option value="Second">Second Semester</option>
              </select>
            )}
          </div>
          <textarea
            rows={4}
            value={upQuestionText}
            onChange={(e) => setUpQuestionText(e.target.value)}
            placeholder="Paste question text (or attach PDF/image below)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <input
            type="file"
            accept=".pdf,image/*"
            onChange={(e) => setUpFile(e.target.files?.[0] || null)}
            className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-500/20 file:px-3 file:py-1.5 file:font-bold file:text-indigo-700 dark:file:text-indigo-300"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadDeptOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingDept}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {uploadingDept ? "Uploading..." : "Submit PQ"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Document Viewer Modal */}
      <ModalDialog
        open={Boolean(viewingFileUrl)}
        onClose={() => setViewingFileUrl(null)}
        title="Past Question Document"
        maxWidthClass="max-w-3xl"
      >
        {viewingFileUrl && (
          <div className="space-y-3">
            {viewingFileUrl.toLowerCase().includes(".pdf") ? (
              <iframe src={viewingFileUrl} className="h-[70vh] w-full rounded-xl bg-white" />
            ) : (
              <img src={viewingFileUrl} alt="Past Question" className="mx-auto max-h-[70vh] rounded-xl" />
            )}
            <div className="flex justify-end">
              <a
                href={viewingFileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in New Tab
              </a>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
