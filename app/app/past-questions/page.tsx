"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Camera,
  CheckCircle2,
  CloudOff,
  Download,
  ExternalLink,
  FileSearch,
  Globe,
  Grid,
  Lightbulb,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { pastQuestionsApi } from "@/lib/api/student-core.api";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { extractWebApiError } from "@/lib/api/web-client";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";
import { ModalDialog } from "@/components/ui/ModalDialog";

const MAX_SCAN_PAGES = 6;

const FIND_EXAM_BODIES: { value: string; label: string }[] = [
  { value: "WAEC", label: "WAEC" },
  { value: "NECO", label: "NECO" },
  { value: "JAMB", label: "JAMB (UTME)" },
  { value: "NABTEB", label: "NABTEB" },
  { value: "BECE", label: "BECE" },
  { value: "POST_UTME", label: "Post-UTME" },
  { value: "UNIVERSITY", label: "University" },
];
const FIND_PAPER_TYPES = ["Objective", "Theory"];
const FIND_YEAR_RE = /^(19|20)\d{2}(\/(19|20)?\d{2})?$/;

type ScanPageItem = {
  id: string;
  file: File;
  previewUrl: string;
};

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function normalizeTextValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const v = value as Record<string, unknown>;
    return String(v.point || v.text || v.title || "");
  }
  return String(value ?? "");
}

export default function PastQuestionsPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const userId = user?.id || "";
  const isIndependent = !user?.schoolId;
  const isTertiary = Boolean(
    !isIndependent && (entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType)),
  );

  const copy = useMemo(() => {
    if (isIndependent) {
      return {
        pageSubtitle:
          "Scan past exam papers, track recurring topics across years, and practise shared exam papers.",
        bankTabLabel: "Shared PQ Bank",
        scanTitlePlaceholder: "Paper title (e.g. WAEC Biology 2024)",
        scanSubjectPlaceholder: "Subject (optional, e.g. Biology)",
        bankSearchPlaceholder: "Search subject, exam or topic...",
        bankLoadingText: "Loading shared past questions...",
        bankEmptyText: "No shared past questions match this filter yet.",
        uploadModalTitle: "Upload Past Question",
        uploadModalSubtitle:
          "Share a past exam paper or question with the public study bank.",
        uploadCodePlaceholder: "Subject (e.g. Biology, Physics)",
        uploadYearPlaceholder: "Exam Year (e.g. 2024)",
        uploadTitlePlaceholder: "Paper / Topic Title (e.g. WAEC 2024 Paper 2)",
        uploadLevelPlaceholder: "Exam / Class (optional, e.g. WAEC, JAMB, SS3)",
        uploadRequiredError: "Subject, paper title and exam year are required.",
        verifiedLabel: "Verified",
      };
    }
    if (!isTertiary) {
      return {
        pageSubtitle:
          "Scan past exam papers, track recurring topics across years, and practise school exam archives.",
        bankTabLabel: "School PQ Bank",
        scanTitlePlaceholder: "Paper title (e.g. SS3 Mock Mathematics 2024)",
        scanSubjectPlaceholder: "Subject (optional, e.g. Mathematics)",
        bankSearchPlaceholder: "Search subject or topic...",
        bankLoadingText: "Loading school past questions...",
        bankEmptyText: "No school past questions match this filter yet.",
        uploadModalTitle: "Upload School Past Question",
        uploadModalSubtitle:
          "Contribute a past exam paper to your school's study archive.",
        uploadCodePlaceholder: "Subject (e.g. Mathematics)",
        uploadYearPlaceholder: "Year (e.g. 2024)",
        uploadTitlePlaceholder: "Paper Title (e.g. SS3 Mock Exam)",
        uploadLevelPlaceholder: "Class (e.g. SS 3)",
        uploadRequiredError: "Subject, paper title and year are required.",
        verifiedLabel: "Teacher Verified",
      };
    }
    return {
      pageSubtitle:
        "Scan past papers, track recurring topics across years, and solve 10-year departmental PQs.",
      bankTabLabel: "Departmental PQs",
      scanTitlePlaceholder: "Paper title (e.g. CSC 201 2024 Exam)",
      scanSubjectPlaceholder: "Course / Subject (optional, e.g. CSC 201)",
      bankSearchPlaceholder: "Search CSC 201, Thermodynamics, GST 101...",
      bankLoadingText: "Loading departmental past questions...",
      bankEmptyText: "No departmental past questions match this filter yet.",
      uploadModalTitle: "Upload Departmental Past Question",
      uploadModalSubtitle:
        "Contribute a past question to your institution or inter-campus archive.",
      uploadCodePlaceholder: "Course Code (e.g. CSC 201)",
      uploadYearPlaceholder: "Academic Year (e.g. 2024/2025)",
      uploadTitlePlaceholder: "Course Title (e.g. Computer Programming)",
      uploadLevelPlaceholder: "Level (e.g. 200L)",
      uploadRequiredError: "Course code, course title and academic year are required.",
      verifiedLabel: "Lecturer Verified",
    };
  }, [isIndependent, isTertiary]);

  const { badgeTextFor } = usePremiumStudyAccess();
  const [tab, setTab] = useState<"PAPERS" | "FREQUENCY" | "BANK">("PAPERS");
  // If the user isn't at a tertiary institution, never leave them on the hidden bank tab.
  useEffect(() => {
    if (tab === "BANK" && !isTertiary) setTab("PAPERS");
  }, [tab, isTertiary]);

  // My Papers & PQ Scanner state
  const [scanTitle, setScanTitle] = useState("");
  const [scanSubject, setScanSubject] = useState("");
  const [scanYear, setScanYear] = useState("");
  const [scanPages, setScanPages] = useState<ScanPageItem[]>([]);
  const scanPagesRef = useRef<ScanPageItem[]>([]);
  scanPagesRef.current = scanPages;
  const [scanning, setScanning] = useState(false);
  // Find a paper online
  const [findOpen, setFindOpen] = useState(false);
  const [findExamBody, setFindExamBody] = useState("WAEC");
  const [findSubject, setFindSubject] = useState("");
  const [findYear, setFindYear] = useState("");
  const [findPaperType, setFindPaperType] = useState("");
  const [findCourseOrSchool, setFindCourseOrSchool] = useState("");
  const [findNotFound, setFindNotFound] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const findNeedsCourse = findExamBody === "UNIVERSITY" || findExamBody === "POST_UTME";
  const findYearOk = FIND_YEAR_RE.test(findYear.trim());
  const findExamLabel =
    FIND_EXAM_BODIES.find((e) => e.value === findExamBody)?.label ?? findExamBody;
  const [activePaperId, setActivePaperId] = useState<string | null>(null);
  // Deep link from a "paper ready" notification: ?pastQuestionId=<id>
  const searchParams = useSearchParams();
  const deepLinkPaperId = searchParams?.get("pastQuestionId") || null;
  useEffect(() => {
    if (deepLinkPaperId) {
      setTab("PAPERS");
      setActivePaperId(deepLinkPaperId);
    }
  }, [deepLinkPaperId]);
  const [openAnswers, setOpenAnswers] = useState<Record<string, boolean>>({});
  const [loadingAnswerKey, setLoadingAnswerKey] = useState<string | null>(null);
  const [modelAnswers, setModelAnswers] = useState<Record<string, any>>({});
  const [selfMarks, setSelfMarks] = useState<Record<string, boolean>>({});
  const [solvingKey, setSolvingKey] = useState<string | null>(null);

  // Topic Frequency state
  const [freqSubject, setFreqSubject] = useState("");

  // Shared / School / Departmental PQ Bank state
  const [bankSearch, setBankSearch] = useState("");
  const [bankScope, setBankScope] = useState<"MY_SCHOOL" | "ALL_UNIVERSITIES">(
    isIndependent ? "ALL_UNIVERSITIES" : "MY_SCHOOL",
  );
  useEffect(() => {
    if (isIndependent && bankScope === "MY_SCHOOL") {
      setBankScope("ALL_UNIVERSITIES");
    }
  }, [isIndependent, bankScope]);
  const [bankCourseFilter, setBankCourseFilter] = useState("");
  const [bankYearFilter, setBankYearFilter] = useState("");
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [uploadBankOpen, setUploadBankOpen] = useState(false);
  const [upCourseCode, setUpCourseCode] = useState("");
  const [upCourseTitle, setUpCourseTitle] = useState("");
  const [upDepartment, setUpDepartment] = useState("");
  const [upYear, setUpYear] = useState(String(new Date().getFullYear()));
  const [upLevel, setUpLevel] = useState("");
  const [upSemester, setUpSemester] = useState("First Semester");
  const [upSharedPublicly, setUpSharedPublicly] = useState(true);
  const [upQuestionText, setUpQuestionText] = useState("");
  const [upFile, setUpFile] = useState<File | null>(null);
  const [uploadingBank, setUploadingBank] = useState(false);
  const [viewingFileUrl, setViewingFileUrl] = useState<string | null>(null);
  const [offlineCache, setOfflineCache] = useState<{
    syncedAt: string | null;
    items: any[];
  }>({ syncedAt: null, items: [] });
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [bankSolutions, setBankSolutions] = useState<Record<string, any>>({});
  const [solvingBankId, setSolvingBankId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const p of scanPagesRef.current) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    setSelfMarks({});
    setOpenAnswers({});
    setModelAnswers({});
    setLoadingAnswerKey(null);
  }, [activePaperId]);

  useEffect(() => {
    void pastQuestionsApi.getOfflineBundle(userId).then(setOfflineCache);
  }, [userId]);

  const { data: papersRes, isLoading: papersLoading } = useQuery({
    queryKey: ["web", "pq", "papers"],
    queryFn: () => pastQuestionsApi.listPapers(),
    // Poll every 8 s while a background "Find a paper online" search is still running.
    refetchInterval: (query) =>
      (query.state.data?.papers || []).some((p: { processing?: boolean }) => p?.processing) ? 8_000 : false,
  });

  // Tell the user when a background "Find a paper online" search finishes.
  const processingRef = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    if (!papersRes) return;
    const list: Array<{ id?: string; title?: string; processing?: boolean }> = papersRes.papers || [];
    const prev = processingRef.current;
    const now = new Map<string, string>(
      list.filter((p) => p?.processing).map((p) => [String(p.id), String(p.title || "")]),
    );
    if (prev) {
      prev.forEach((_title, id) => {
        if (now.has(id)) return;
        const ready = list.find((p) => p?.id === id);
        if (ready) {
          void queryClient.invalidateQueries({ queryKey: ["web", "pq", "detail", id] });
          void queryClient.invalidateQueries({ queryKey: ["web", "pq", "frequency"] });
          toast.success("Your paper is ready", {
            description: ready.title,
            duration: 10_000,
            action: {
              label: "Open",
              onClick: () => {
                setTab("PAPERS");
                setActivePaperId(id);
              },
            },
          });
        } else {
          setActivePaperId((cur) => (cur === id ? null : cur));
          toast.info("We couldn't find that paper (you weren't charged).", { duration: 8000 });
        }
      });
    }
    processingRef.current = now;
  }, [papersRes, queryClient]);

  const { data: freqAllRes } = useQuery({
    queryKey: ["web", "pq", "frequency", ""],
    queryFn: () => pastQuestionsApi.frequency(),
    enabled: tab === "FREQUENCY",
  });

  const { data: freqRes, isLoading: freqLoading } = useQuery({
    queryKey: ["web", "pq", "frequency", freqSubject],
    queryFn: () => pastQuestionsApi.frequency(freqSubject || undefined),
    enabled: tab === "FREQUENCY",
  });

  const { data: paperDetailRes, isLoading: paperDetailLoading } = useQuery({
    queryKey: ["web", "pq", "detail", activePaperId],
    queryFn: () => pastQuestionsApi.getPaper(activePaperId!),
    enabled: Boolean(activePaperId),
  });

  const { data: bankRes, isLoading: bankLoading } = useQuery({
    queryKey: [
      "web",
      "pq",
      "departmental",
      bankScope,
      bankSearch,
      bankCourseFilter,
      bankYearFilter,
    ],
    queryFn: () =>
      pastQuestionsApi.listDepartmental({
        schoolScope: isIndependent ? "ALL_UNIVERSITIES" : bankScope,
        search: bankSearch || undefined,
        courseCode: bankCourseFilter || undefined,
        academicYear: bankYearFilter || undefined,
      }),
    enabled: tab === "BANK" && isTertiary,
  });

  const handleAddScanFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = "";
    if (!incoming.length) return;
    setScanPages((prev) => {
      const remaining = Math.max(0, MAX_SCAN_PAGES - prev.length);
      const added = incoming.slice(0, remaining).map((file, idx) => ({
        id: `${Date.now()}-${prev.length + idx}-${file.name}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      if (incoming.length > remaining) {
        toast.info(`You can scan up to ${MAX_SCAN_PAGES} pages at once.`);
      }
      return [...prev, ...added];
    });
  };

  const handleRemoveScanPage = (pageId: string) => {
    setScanPages((prev) => {
      const target = prev.find((p) => p.id === pageId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== pageId);
    });
  };

  const handleScanPq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scanPages.length === 0) {
      toast.error("Select 1 to 6 photos of past question pages.");
      return;
    }
    setScanning(true);
    try {
      const images = await Promise.all(
        scanPages.slice(0, MAX_SCAN_PAGES).map((p) => fileToBase64(p.file)),
      );
      const res = await pastQuestionsApi.scanPaper({
        images,
        title: scanTitle.trim() || undefined,
        subject: scanSubject.trim() || undefined,
        year: scanYear.trim() || undefined,
      });
      toast.success("Past question scanned & analyzed!");
      for (const p of scanPages) URL.revokeObjectURL(p.previewUrl);
      setScanPages([]);
      setScanTitle("");
      setScanSubject("");
      setScanYear("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["web", "pq", "papers"] }),
        queryClient.invalidateQueries({ queryKey: ["web", "pq", "frequency"] }),
      ]);
      if (res.paper?.id) setActivePaperId(res.paper.id);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setScanning(false);
    }
  };

  const handleFindPaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (finding) return;
    if (findSubject.trim().length < 2) {
      toast.error("Enter the subject (e.g. Biology).");
      return;
    }
    if (!findYearOk) {
      toast.error("Enter the year, e.g. 2019 or 2019/2020.");
      return;
    }
    setFinding(true);
    setFindNotFound(null);
    try {
      const res = await pastQuestionsApi.findPaperOnline({
        examBody: findExamBody,
        subject: findSubject.trim(),
        year: findYear.trim(),
        paperType: findPaperType || undefined,
        courseOrSchool: findNeedsCourse ? findCourseOrSchool.trim() || undefined : undefined,
      });
      if ("queued" in res && res.queued) {
        setFindOpen(false);
        setFindSubject("");
        setFindYear("");
        setFindPaperType("");
        setFindCourseOrSchool("");
        setTab("PAPERS");
        toast.info(res.message || "Searching the web for this paper... we'll notify you when it's ready.", {
          duration: 6000,
        });
        void queryClient.invalidateQueries({ queryKey: ["web", "pq", "papers"] });
        return;
      }
      if (!res.found) {
        setFindNotFound(
          res.message || "We couldn't find that paper online. Nothing was charged.",
        );
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["web", "pq", "papers"] }),
        queryClient.invalidateQueries({ queryKey: ["web", "pq", "frequency"] }),
        queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"] }),
      ]);
      if (res.paper?.id) {
        queryClient.setQueryData(["web", "pq", "detail", res.paper.id], {
          success: true,
          paper: res.paper,
        });
        setActivePaperId(res.paper.id);
      }
      setFindOpen(false);
      setFindSubject("");
      setFindYear("");
      setFindPaperType("");
      setFindCourseOrSchool("");
      if (res.partial) {
        toast.warning(
          `${res.message ? `${res.message} ` : ""}Only some of the questions were found online. The full paper is at the source links.`,
          { duration: 8000 },
        );
      } else {
        toast.success(res.message || "Paper found and added to My Papers!");
      }
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      // The global 403 handler already opens the credits / upgrade prompt for this.
      if (code !== "PREMIUM_STUDY_LIMIT") toast.error(extractWebApiError(err));
    } finally {
      setFinding(false);
    }
  };

  const handleToggleModelAnswer = async (paperId: string, qKey: string) => {
    const currentlyOpen = Boolean(openAnswers[qKey]);
    if (currentlyOpen) {
      setOpenAnswers((prev) => ({ ...prev, [qKey]: false }));
      return;
    }
    setOpenAnswers((prev) => ({ ...prev, [qKey]: true }));
    if (modelAnswers[qKey] !== undefined) return;

    setLoadingAnswerKey(qKey);
    try {
      const res = await pastQuestionsApi.getModelAnswer(paperId, qKey);
      if (res?.answer) {
        setModelAnswers((prev) => ({ ...prev, [qKey]: res.answer }));
      }
    } catch {
      // Fall back to Generate model answer UI when no cached answer exists yet
    } finally {
      setLoadingAnswerKey(null);
    }
  };

  const handleGenerateModelAnswer = async (paperId: string, qKey: string) => {
    setSolvingKey(qKey);
    try {
      const res = await pastQuestionsApi.generateModelAnswer(paperId, qKey);
      if (res.answer) {
        setModelAnswers((prev) => ({ ...prev, [qKey]: res.answer }));
        setOpenAnswers((prev) => ({ ...prev, [qKey]: true }));
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSolvingKey(null);
    }
  };

  const handleSelfMark = async (paperId: string, qKey: string, correct: boolean) => {
    try {
      const res = await pastQuestionsApi.selfMark(paperId, qKey, correct);
      setSelfMarks((prev) => ({ ...prev, [qKey]: correct }));
      if (!correct && res?.addedToReview) {
        toast.info(
          "Added to your review deck — this question will come back in your Spark Drill.",
        );
      } else {
        toast.success(correct ? "Marked as right!" : "Saved for more practice.");
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleUploadBankPq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upCourseCode.trim() || !upCourseTitle.trim() || !upYear.trim()) {
      toast.error(copy.uploadRequiredError);
      return;
    }
    if (!upQuestionText.trim() && !upFile) {
      toast.error("Paste question text or attach a PDF/image file.");
      return;
    }
    setUploadingBank(true);
    try {
      let fileBase64: string | undefined;
      if (upFile) {
        fileBase64 = await fileToBase64(upFile);
      }
      await pastQuestionsApi.uploadDepartmental({
        courseCode: upCourseCode.trim().toUpperCase(),
        courseTitle: upCourseTitle.trim(),
        academicYear: upYear.trim(),
        departmentName: isTertiary
          ? upDepartment.trim() || "General Department"
          : isIndependent
            ? "Public Exam Bank"
            : "School Archive",
        levelCode: upLevel.trim() || undefined,
        semester: isTertiary ? upSemester : undefined,
        examType: isTertiary ? "Semester Exam" : "Past Exam",
        questionText: upQuestionText.trim() || undefined,
        fileBase64,
        fileName: upFile?.name,
        isSharedPublicly: isIndependent ? true : isTertiary ? upSharedPublicly : false,
      });
      toast.success("Past question uploaded to the bank!");
      setUploadBankOpen(false);
      setUpCourseCode("");
      setUpCourseTitle("");
      setUpDepartment("");
      setUpLevel("");
      setUpQuestionText("");
      setUpFile(null);
      await queryClient.invalidateQueries({ queryKey: ["web", "pq", "departmental"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setUploadingBank(false);
    }
  };

  const handleSyncOffline = async () => {
    setSyncingOffline(true);
    try {
      const synced = await pastQuestionsApi.syncOfflineBundle(
        userId,
        bankCourseFilter || undefined,
      );
      setOfflineCache(synced);
      toast.success(`Synced ${synced.items.length} PQs for offline study!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSyncingOffline(false);
    }
  };

  const papers = papersRes?.papers || [];
  const activePaper = paperDetailRes?.paper;
  const freqSubjects = (freqSubject ? freqAllRes?.subjects : freqRes?.subjects) || [];

  const bankItems = useMemo(() => {
    if (offlineOnly) {
      return (offlineCache.items || []).filter((pq: any) => {
        if (bankCourseFilter && pq.courseCode !== bankCourseFilter) return false;
        if (bankYearFilter && pq.academicYear !== bankYearFilter) return false;
        if (bankSearch.trim()) {
          const q = bankSearch.trim().toLowerCase();
          return (
            String(pq.courseCode || "").toLowerCase().includes(q) ||
            String(pq.courseTitle || "").toLowerCase().includes(q) ||
            String(pq.questionText || "").toLowerCase().includes(q)
          );
        }
        return true;
      });
    }
    return bankRes?.items || [];
  }, [offlineOnly, offlineCache.items, bankRes?.items, bankCourseFilter, bankYearFilter, bankSearch]);

  const markedCount = Object.keys(selfMarks).length;
  const rightCount = Object.values(selfMarks).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Past Questions &amp; AI
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          {[
            { id: "PAPERS" as const, label: "My Papers" },
            { id: "FREQUENCY" as const, label: "Topic Frequency" },
            // Same as mobile: the 10-year departmental bank is for university / polytechnic students only.
            ...(isTertiary ? [{ id: "BANK" as const, label: copy.bankTabLabel }] : []),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "PAPERS" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-5">
            {/* Scan a Paper Card */}
            <form
              onSubmit={handleScanPq}
              className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs"
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Camera className="h-4 w-4 text-indigo-500" />
                Scan a Paper
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Snap or upload up to {MAX_SCAN_PAGES} pages. We pull out every question, its
                topic, and get model answers ready.
              </p>
              <input
                value={scanTitle}
                onChange={(e) => setScanTitle(e.target.value)}
                placeholder={copy.scanTitlePlaceholder}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={scanSubject}
                  onChange={(e) => setScanSubject(e.target.value)}
                  placeholder={copy.scanSubjectPlaceholder}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <input
                  value={scanYear}
                  onChange={(e) => setScanYear(e.target.value)}
                  placeholder="Year (optional, e.g. 2024)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>

              {scanPages.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {scanPages.map((p, i) => (
                    <div key={p.id} className="relative shrink-0 text-center">
                      <img
                        src={p.previewUrl}
                        alt={`Page ${i + 1}`}
                        className="h-24 w-18 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                      />
                      <button
                        type="button"
                        disabled={scanning}
                        onClick={() => handleRemoveScanPage(p.id)}
                        aria-label={`Remove page ${i + 1}`}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/80 text-white hover:bg-rose-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                      <span className="mt-1 block text-[10px] font-semibold text-slate-400">
                        Page {i + 1}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {scanPages.length < MAX_SCAN_PAGES && (
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  capture="environment"
                  disabled={scanning}
                  onChange={handleAddScanFiles}
                  className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-500/20 file:px-3 file:py-1.5 file:font-bold file:text-indigo-700 dark:file:text-indigo-300"
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={scanning || scanPages.length === 0}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {scanning
                    ? "Reading your paper..."
                    : scanPages.length > 0
                      ? `Scan ${scanPages.length} Page${scanPages.length === 1 ? "" : "s"}`
                      : "Scan Pages"}
                </button>
                {badgeTextFor("pq_scan") && (
                  <PremiumLimitBadge text={badgeTextFor("pq_scan")!} />
                )}
              </div>
              {scanning && (
                <p className="text-center text-[11px] text-slate-400">
                  This can take up to a minute.
                </p>
              )}
            </form>

            {/* Find a Paper Online Card */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Globe className="h-4 w-4 text-indigo-500" />
                Find a Paper Online
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                No copy to hand? Pick the exam, subject and year and we&apos;ll search the web
                for the real paper. If we can&apos;t find it, nothing is charged.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFindNotFound(null);
                    setFindOpen(true);
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-600 py-2.5 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Find a paper online
                </button>
                {badgeTextFor("pq_find") && (
                  <PremiumLimitBadge text={badgeTextFor("pq_find")!} />
                )}
              </div>
            </div>

            {/* Your Papers List */}
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-2">
              <p className="px-2 text-[11px] font-bold uppercase text-slate-400">
                My Papers ({papers.length})
              </p>
              {papersLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">Loading papers...</p>
              ) : papers.length === 0 ? (
                <div className="py-6 px-3 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-slate-700 dark:text-slate-300">
                    No past questions yet
                  </p>
                  <p>
                    Scan a past question paper or find one online above to practise question by
                    question and see which topics come up most.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {papers.map((p: any) =>
                    p.processing ? (
                      <div
                        key={p.id}
                        className="w-full rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-3 text-left text-xs space-y-1"
                        aria-busy="true"
                      >
                        <p className="font-bold text-slate-900 dark:text-white">{p.title}</p>
                        <p className="flex items-center gap-1.5 text-slate-500">
                          <RefreshCw className="h-3 w-3 animate-spin text-indigo-500" />
                          Searching the web... we&apos;ll notify you when it&apos;s ready.
                        </p>
                      </div>
                    ) : (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setActivePaperId(p.id)}
                      className={`w-full rounded-xl border p-3 text-left text-xs cursor-pointer space-y-1.5 ${
                        activePaperId === p.id
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                          : "border-slate-100 dark:border-slate-800 hover:border-indigo-300"
                      }`}
                    >
                      <p className="font-bold text-slate-900 dark:text-white">{p.title}</p>
                      <p className="text-slate-500">
                        {p.subject} · {p.year}
                        {p.questionCount ? ` · ${p.questionCount} questions` : ""}
                        {!p.isMine && !isIndependent ? " · School" : ""}
                      </p>
                      {Array.isArray(p.topTopics) && p.topTopics.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {p.topTopics.slice(0, 3).map((t: any) => (
                            <span
                              key={t.name}
                              className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300"
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                    ),
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Paper Study View */}
          <div className="lg:col-span-7">
            {!activePaperId ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                <FileSearch className="h-10 w-10 text-indigo-400" />
                <p className="mt-3 text-sm font-bold">Select a Past Question Paper</p>
                <p className="mt-1 text-xs text-slate-500 max-w-sm">
                  View extracted questions, read or generate AI marking-scheme answers, and
                  self-mark to update your topic mastery.
                </p>
              </div>
            ) : paperDetailLoading ? (
              <div className="flex min-h-[320px] items-center justify-center rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-xs text-slate-400">
                Loading paper questions...
              </div>
            ) : !activePaper ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                Couldn&apos;t open this paper. Please select another paper or try again.
              </div>
            ) : activePaper.processing ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                <RefreshCw className="h-6 w-6 animate-spin text-indigo-500" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{activePaper.title}</p>
                <p>{activePaper.hint || "Still searching the web for this paper..."}</p>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="space-y-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {activePaper.title}
                    </h2>
                    {badgeTextFor("model_answer") && (
                      <PremiumLimitBadge text={badgeTextFor("model_answer")!} />
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {activePaper.subject} · {activePaper.year} ·{" "}
                    {(activePaper.questions || []).length} question
                    {(activePaper.questions || []).length === 1 ? "" : "s"}
                  </p>
                  {Array.isArray(activePaper.topics) && activePaper.topics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activePaper.topics.slice(0, 8).map((t: any) => (
                        <span
                          key={t.name}
                          className="rounded-lg bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-300"
                        >
                          {t.name} · {Math.round(t.probability || 0)}%
                        </span>
                      ))}
                    </div>
                  )}
                  {markedCount > 0 && (
                    <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 pt-1">
                      Self-marked: {rightCount}/{markedCount} right
                    </p>
                  )}
                </div>

                {Array.isArray(activePaper.sources) && activePaper.sources.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs space-y-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Source</p>
                    <p className="text-[11px] text-slate-500">
                      Questions found online; check the source for the full paper.
                    </p>
                    <ul className="space-y-1.5">
                      {activePaper.sources.map((src: { url: string; title?: string }, i: number) => (
                        <li key={`${src.url}-${i}`}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-start gap-1.5 font-bold text-indigo-600 dark:text-indigo-300 hover:underline break-all"
                          >
                            <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {src.title || src.url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activePaper.questionsAvailable === false ||
                (activePaper.questions || []).length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 text-center text-xs text-slate-500">
                    {activePaper.hint ||
                      "No individual questions were extracted from this paper yet. Scan its pages to get model answers and self-marking."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activePaper.questions.map((q: any) => {
                      const ans = modelAnswers[q.key];
                      const marked = selfMarks[q.key];
                      const isOpen = Boolean(openAnswers[q.key]);
                      const isLoadingAns = loadingAnswerKey === q.key;
                      const markingPoints = Array.isArray(ans?.markingPoints)
                        ? ans.markingPoints
                        : [];
                      const totalMarks = markingPoints.reduce(
                        (sum: number, mp: any) =>
                          sum + (typeof mp === "object" && mp ? Number(mp.marks || 0) : 0),
                        0,
                      );

                      return (
                        <div
                          key={q.key}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-indigo-600 px-2 text-xs font-extrabold text-white">
                                {q.number}
                              </span>
                              <span className="font-bold text-slate-600 dark:text-slate-300">
                                {q.topic}
                                {q.marks
                                  ? ` · ${q.marks} mark${q.marks === 1 ? "" : "s"}`
                                  : ""}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleModelAnswer(activePaper.id, q.key)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-500/40 px-2.5 py-1.5 font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
                              >
                                <Lightbulb className="h-3.5 w-3.5" />
                                {isOpen ? "Hide answer" : "Model answer"}
                                {(q.hasModelAnswer || ans) && !isOpen && (
                                  <span className="ml-0.5 rounded bg-emerald-500/15 px-1.5 py-0.2 text-[10px] text-emerald-600 dark:text-emerald-300">
                                    Free
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSelfMark(activePaper.id, q.key, true)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-bold cursor-pointer ${
                                  marked === true
                                    ? "bg-emerald-600 text-white"
                                    : "border border-slate-200 dark:border-slate-700 text-emerald-600"
                                }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Got it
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
                            </div>
                          </div>

                          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                            {q.text}
                          </p>

                          {Array.isArray(q.options) && q.options.length > 0 && (
                            <div className="space-y-1 pl-2">
                              {q.options.map((opt: string, idx: number) => (
                                <p
                                  key={idx}
                                  className="text-xs text-slate-600 dark:text-slate-300"
                                >
                                  {opt}
                                </p>
                              ))}
                            </div>
                          )}

                          {isOpen && (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2.5">
                              {isLoadingAns ? (
                                <p className="text-slate-400">Checking for saved model answer...</p>
                              ) : !ans ? (
                                <div className="space-y-2.5">
                                  <p className="text-slate-600 dark:text-slate-300">
                                    Get a step-by-step, marking-scheme style answer. Once
                                    generated it&apos;s free for everyone studying this paper.
                                  </p>
                                  <button
                                    type="button"
                                    disabled={solvingKey === q.key}
                                    onClick={() =>
                                      void handleGenerateModelAnswer(activePaper.id, q.key)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {solvingKey === q.key
                                      ? "Generating..."
                                      : "Generate model answer"}
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                                    Working
                                  </p>
                                  <ol className="list-decimal pl-4 space-y-1 text-slate-700 dark:text-slate-200">
                                    {(ans.steps || []).map((st: unknown, i: number) => (
                                      <li key={i}>{normalizeTextValue(st)}</li>
                                    ))}
                                  </ol>
                                  <p className="font-bold text-slate-900 dark:text-white pt-1">
                                    Final answer: {normalizeTextValue(ans.finalAnswer)}
                                  </p>
                                  {markingPoints.length > 0 && (
                                    <div className="pt-1 space-y-1">
                                      <p className="font-bold text-indigo-700 dark:text-indigo-300">
                                        Marking scheme{totalMarks ? ` (${totalMarks} marks)` : ""}
                                      </p>
                                      <div className="space-y-1">
                                        {markingPoints.map((mp: any, i: number) => {
                                          const pointText =
                                            typeof mp === "string"
                                              ? mp
                                              : normalizeTextValue(mp?.point);
                                          const marks =
                                            typeof mp === "object" && mp ? Number(mp.marks || 0) : 0;
                                          return (
                                            <div
                                              key={i}
                                              className="flex items-start justify-between gap-2 text-slate-700 dark:text-slate-300"
                                            >
                                              <span>• {pointText}</span>
                                              {marks > 0 && (
                                                <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                                                  {marks}m
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                  {Array.isArray(ans.commonMistakes) &&
                                    ans.commonMistakes.length > 0 && (
                                      <div className="pt-1 space-y-0.5">
                                        <p className="font-bold text-amber-700 dark:text-amber-300">
                                          Common mistakes
                                        </p>
                                        <ul className="space-y-0.5 text-slate-700 dark:text-slate-300">
                                          {ans.commonMistakes.map((cm: unknown, i: number) => (
                                            <li key={i}>⚠️ {normalizeTextValue(cm)}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  <p className="text-[11px] italic text-slate-400 pt-1">
                                    Compare with your answer, then mark yourself Got it or Missed
                                    above.
                                  </p>
                                </div>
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
          </div>
        </div>
      )}

      {tab === "FREQUENCY" && (
        <div className="space-y-5">
          {/* Subject Filter Chips */}
          <div className="flex flex-wrap items-center gap-2">
            {["", ...freqSubjects].map((s: string) => {
              const active = freqSubject === s;
              return (
                <button
                  key={s || "__all"}
                  type="button"
                  onClick={() => setFreqSubject(s)}
                  className={`rounded-full border px-4 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-400"
                  }`}
                >
                  {s || "All subjects"}
                </button>
              );
            })}
          </div>

          {freqLoading ? (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-400">
              Loading topic frequency...
            </div>
          ) : !freqRes || !(freqRes.topics || []).length ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-xs space-y-2">
              <Grid className="mx-auto h-9 w-9 text-slate-400" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                No topic data yet
              </p>
              <p className="text-slate-500 max-w-md mx-auto">
                Scan papers from different years of the same subject to see which topics keep
                coming back.
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Most frequent topics
                </h2>
                <p className="text-xs text-slate-500">
                  From {freqRes.totalPapers} paper{freqRes.totalPapers === 1 ? "" : "s"}
                  {!isIndependent && freqRes.includesSchoolPapers
                    ? " (yours + your school's)"
                    : ""}
                  . Filled squares = the topic appeared that year.
                </p>
              </div>

              <div className="overflow-x-auto">
                <div className="inline-block min-w-full space-y-2.5 text-xs">
                  {/* Year headers */}
                  <div className="flex items-center gap-2">
                    <div className="w-56 shrink-0 font-bold text-slate-400">Topic</div>
                    <div className="flex items-center gap-1.5">
                      {(freqRes.years || []).map((y: string) => (
                        <span
                          key={y}
                          className="w-8 text-center font-mono text-[11px] font-bold text-slate-400"
                        >
                          {y === "Unknown" ? "?" : `'${y.slice(-2)}`}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Topic rows */}
                  {(freqRes.topics || []).map((t: any) => {
                    const yearsArr: string[] = Array.isArray(t.years) ? t.years : [];
                    return (
                      <div key={t.name} className="flex items-center gap-2">
                        <div className="w-56 shrink-0 pr-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {t.name}
                            </span>
                            <span className="shrink-0 font-extrabold text-indigo-600 dark:text-indigo-400">
                              {Math.round(Number(t.share || 0))}%
                            </span>
                          </div>
                          {t.label && (
                            <p className="text-[11px] text-slate-400 truncate">{t.label}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(freqRes.years || []).map((y: string) => {
                            const hit = yearsArr.includes(y);
                            return (
                              <span
                                key={y}
                                title={`${t.name} (${y}): ${hit ? "Appeared" : "Not present"}`}
                                className={`h-6 w-8 rounded-md transition-colors ${
                                  hit
                                    ? "bg-indigo-600 dark:bg-indigo-500"
                                    : "bg-indigo-50 dark:bg-slate-800"
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "BANK" && isTertiary && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <input
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder={copy.bankSearchPlaceholder}
                  className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2"
                />
                {isIndependent ? (
                  <span className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300">
                    Public Exam Bank
                  </span>
                ) : (
                  <select
                    value={bankScope}
                    onChange={(e) => setBankScope(e.target.value as any)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                  >
                    <option value="MY_SCHOOL">
                      {isTertiary ? "My Institution" : "My School"}
                    </option>
                    <option value="ALL_UNIVERSITIES">
                      {isTertiary ? "All Campuses" : "All Schools"}
                    </option>
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUploadBankOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Upload PQ
                </button>
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={() => void handleSyncOffline()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3.5 py-2 font-bold text-indigo-700 dark:text-indigo-300 disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {syncingOffline
                    ? "Syncing..."
                    : `Sync Offline Bundle (${offlineCache.items.length})`}
                </button>
                {offlineCache.items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOfflineOnly((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                      offlineOnly
                        ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline Only
                  </button>
                )}
              </div>
            </div>

            {((bankRes?.coursesAvailable?.length ?? 0) > 0 ||
              (bankRes?.yearsAvailable?.length ?? 0) > 0 ||
              bankCourseFilter ||
              bankYearFilter ||
              bankSearch) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
                  Filters:
                </span>
                {(bankRes?.coursesAvailable || []).slice(0, 8).map((c: string) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setBankCourseFilter((prev) => (prev === c ? "" : c))}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      bankCourseFilter === c
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {c}
                  </button>
                ))}
                {(bankRes?.yearsAvailable || []).slice(0, 8).map((y: string) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setBankYearFilter((prev) => (prev === y ? "" : y))}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      bankYearFilter === y
                        ? "bg-violet-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {y}
                  </button>
                ))}
                {(bankCourseFilter || bankYearFilter || bankSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setBankCourseFilter("");
                      setBankYearFilter("");
                      setBankSearch("");
                    }}
                    className="ml-auto text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>

          {bankLoading && !offlineOnly ? (
            <p className="py-10 text-center text-xs text-slate-400">{copy.bankLoadingText}</p>
          ) : bankItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500 space-y-3">
              <CloudOff className="mx-auto h-8 w-8 text-slate-400" />
              <div className="space-y-1">
                <p className="font-bold text-slate-700 dark:text-slate-200">{copy.bankEmptyText}</p>
                {isIndependent && (
                  <p className="max-w-md mx-auto text-[11px] text-slate-400">
                    Past questions uploaded to the public exam bank appear here with AI step-by-step
                    solutions and offline sync.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setUploadBankOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Upload PQ
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {bankItems.map((pq: any) => {
                const sol = bankSolutions[pq.id] || pq.aiSolution || pq.aiSolutionJson;
                const meta = isTertiary
                  ? [pq.departmentName, pq.levelCode, pq.semester].filter(Boolean).join(" · ")
                  : pq.levelCode && pq.levelCode !== "100L"
                    ? pq.levelCode
                    : "";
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
                        <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                          {pq.courseTitle}
                        </h3>
                        {meta && <p className="text-slate-500">{meta}</p>}
                      </div>
                      {pq.isVerifiedByLecturer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 shrink-0">
                          <CheckCircle2 className="h-3 w-3" /> {copy.verifiedLabel}
                        </span>
                      )}
                    </div>

                    <p className="line-clamp-4 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                      {pq.questionText}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePaperId(pq.id);
                          setTab("PAPERS");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Study Questions
                      </button>

                      <button
                        type="button"
                        disabled={solvingBankId === pq.id}
                        onClick={async () => {
                          setSolvingBankId(pq.id);
                          try {
                            const res = await pastQuestionsApi.solveDepartmental(
                              pq.id,
                              Boolean(sol),
                            );
                            setBankSolutions((prev) => ({
                              ...prev,
                              [pq.id]: res.solution,
                            }));
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          } finally {
                            setSolvingBankId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white disabled:opacity-60 cursor-pointer"
                      >
                        {sol ? (
                          <RefreshCw className="h-3.5 w-3.5" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {solvingBankId === pq.id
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
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          AI Step-by-Step Solution
                        </p>
                        {sol.overview && (
                          <p className="text-slate-700 dark:text-slate-300">{sol.overview}</p>
                        )}
                        <div className="space-y-1.5">
                          {(sol.steps || []).map((s: any, idx: number) => (
                            <div key={idx} className="space-y-0.5">
                              <p>
                                <strong>{s.title || `Step ${idx + 1}`}:</strong>{" "}
                                {s.explanation}
                              </p>
                              {s.formulaOrKeyPoint && (
                                <p className="rounded bg-white/70 dark:bg-slate-900/70 px-2 py-1 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                                  {s.formulaOrKeyPoint}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                        {sol.finalAnswer && (
                          <p className="font-bold text-slate-900 dark:text-white pt-1">
                            Answer: {sol.finalAnswer}
                          </p>
                        )}
                        {Array.isArray(sol.markingSchemeTips) &&
                          sol.markingSchemeTips.length > 0 && (
                            <div className="pt-1">
                              <p className="font-bold text-indigo-700 dark:text-indigo-300">
                                Marking Scheme Tips
                              </p>
                              <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-slate-300">
                                {sol.markingSchemeTips.map((tip: unknown, idx: number) => (
                                  <li key={idx}>{normalizeTextValue(tip)}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {Array.isArray(sol.commonMistakes) && sol.commonMistakes.length > 0 && (
                          <div className="pt-1">
                            <p className="font-bold text-amber-700 dark:text-amber-300">
                              Common Mistakes
                            </p>
                            <ul className="space-y-0.5 text-slate-700 dark:text-slate-300">
                              {sol.commonMistakes.map((cm: unknown, idx: number) => (
                                <li key={idx}>⚠️ {normalizeTextValue(cm)}</li>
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
          )}
        </div>
      )}

      {/* Upload Past Question Modal */}
      <ModalDialog
        open={uploadBankOpen}
        onClose={() => setUploadBankOpen(false)}
        title={copy.uploadModalTitle}
        subtitle={copy.uploadModalSubtitle}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleUploadBankPq} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={upCourseCode}
              onChange={(e) => setUpCourseCode(e.target.value)}
              placeholder={copy.uploadCodePlaceholder}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 uppercase"
            />
            <input
              required
              value={upYear}
              onChange={(e) => setUpYear(e.target.value)}
              placeholder={copy.uploadYearPlaceholder}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <input
            required
            value={upCourseTitle}
            onChange={(e) => setUpCourseTitle(e.target.value)}
            placeholder={copy.uploadTitlePlaceholder}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          {isTertiary && (
            <input
              value={upDepartment}
              onChange={(e) => setUpDepartment(e.target.value)}
              placeholder="Department (e.g. Computer Science)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          )}
          <div className={`grid gap-2 ${isTertiary ? "grid-cols-2" : "grid-cols-1"}`}>
            <input
              value={upLevel}
              onChange={(e) => setUpLevel(e.target.value)}
              placeholder={copy.uploadLevelPlaceholder}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            {isTertiary && (
              <select
                value={upSemester}
                onChange={(e) => setUpSemester(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="First Semester">First Semester</option>
                <option value="Second Semester">Second Semester</option>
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
          {isTertiary && (
            <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={upSharedPublicly}
                onChange={(e) => setUpSharedPublicly(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Share publicly across campuses</span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadBankOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingBank}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {uploadingBank ? "Uploading..." : "Submit PQ"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Find a Paper Online Modal */}
      <ModalDialog
        open={findOpen}
        onClose={() => {
          if (!finding) setFindOpen(false);
        }}
        title="Find a Paper Online"
        subtitle="We search the web for the real paper. If we can't find it, nothing is charged."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleFindPaper} className="space-y-3 text-xs">
          <div className="space-y-1.5">
            <p className="font-bold text-slate-700 dark:text-slate-300">Exam</p>
            <div className="flex flex-wrap gap-1.5">
              {FIND_EXAM_BODIES.map((ex) => (
                <button
                  key={ex.value}
                  type="button"
                  disabled={finding}
                  onClick={() => setFindExamBody(ex.value)}
                  className={`rounded-full border px-3 py-1.5 font-bold cursor-pointer disabled:opacity-60 ${
                    findExamBody === ex.value
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              value={findSubject}
              onChange={(e) => setFindSubject(e.target.value)}
              placeholder="Subject, e.g. Biology"
              maxLength={80}
              disabled={finding}
              className="col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              required
              value={findYear}
              onChange={(e) => setFindYear(e.target.value)}
              placeholder="Year, e.g. 2019"
              inputMode="numeric"
              maxLength={9}
              disabled={finding}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          {findNeedsCourse && (
            <input
              value={findCourseOrSchool}
              onChange={(e) => setFindCourseOrSchool(e.target.value)}
              placeholder="Course / school (optional), e.g. UNILAG MTH101"
              maxLength={120}
              disabled={finding}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          )}
          <div className="space-y-1.5">
            <p className="font-bold text-slate-700 dark:text-slate-300">Paper type (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {FIND_PAPER_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={finding}
                  onClick={() => setFindPaperType((cur) => (cur === t ? "" : t))}
                  className={`rounded-full border px-3 py-1.5 font-bold cursor-pointer disabled:opacity-60 ${
                    findPaperType === t
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          {findYear.trim().length >= 4 && !findYearOk && (
            <p className="text-[11px] text-rose-600">Enter the year like 2019 or 2019/2020.</p>
          )}
          {findNotFound && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
              {findNotFound}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {badgeTextFor("pq_find") && <PremiumLimitBadge text={badgeTextFor("pq_find")!} />}
            <button
              type="button"
              disabled={finding}
              onClick={() => setFindOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={finding || findSubject.trim().length < 2 || !findYearOk}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {finding ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSearch className="h-3.5 w-3.5" />
              )}
              {finding ? "Starting..." : "Search"}
            </button>
          </div>
          {finding && (
            <p className="text-center text-[11px] text-slate-400">
              Starting the search for {findExamLabel} {findSubject.trim()} {findYear.trim()}...
            </p>
          )}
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
