"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import {
  studentNotesApi,
  uploadNoteWithProgress,
  type AskNoteMessage,
  type NoteQuizRow,
  type NoteRow,
} from "@/lib/api/student-core.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { StudyAudioPlayer } from "@/components/study/StudyAudioPlayer";
import { SimpleMarkdown } from "@/components/study/SimpleMarkdown";
import { AntiCheatGuard } from "@/components/security/AntiCheatGuard";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";

const normalizeAnswer = (v: unknown) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s"'`.,;:!?()[\]]+|[\s"'`.,;:!?()[\]]+$/g, "");

function isQuestionCorrect(q: any, answer?: string | null): boolean {
  if (!answer || !String(answer).trim()) return false;
  const type = String(q?.type || "MCQ").toUpperCase();
  if (type === "FILL") {
    const accepted = [q?.correct_answer, ...(q?.accepted_answers ?? [])]
      .map(normalizeAnswer)
      .filter(Boolean);
    return accepted.includes(normalizeAnswer(answer));
  }
  return (
    answer === q?.correct_answer ||
    normalizeAnswer(answer) === normalizeAnswer(q?.correct_answer)
  );
}

function getNoteProcessing(n?: NoteRow | null) {
  const proc = n?.processing || {};
  const rawStatus = String(
    proc.status ||
      n?.processingStatus ||
      n?.processing_status ||
      n?.status ||
      "READY",
  ).toUpperCase();
  const errorCode = String(
    proc.errorCode || n?.processingErrorCode || "",
  ).toUpperCase();
  const isSubLocked =
    rawStatus === "SUBSCRIPTION_REQUIRED" ||
    (rawStatus === "FAILED" && errorCode === "SUBSCRIPTION_REQUIRED");
  const isProcessing = rawStatus === "QUEUED" || rawStatus === "PROCESSING";
  const isFailed = rawStatus === "FAILED" && !isSubLocked;
  const isReady = rawStatus === "READY";
  const progress = Math.max(
    0,
    Math.min(
      100,
      Number(proc.progress ?? n?.processingProgress ?? (isReady ? 100 : 0)),
    ),
  );
  const stage = String(proc.stage || n?.processingStage || (isProcessing ? "queued" : "")).toLowerCase();
  const error = String(proc.error || n?.processingError || n?.errorMessage || "");
  const pageCount =
    proc.pageCount ?? n?.pageCount ?? null;
  const pagesProcessed = Number(proc.pagesProcessed ?? n?.pagesProcessed ?? 0);
  const chunksTotal = Number(proc.chunksTotal ?? n?.chunksTotal ?? 0);
  const chunksDone = Number(proc.chunksDone ?? n?.chunksDone ?? 0);
  return {
    status: rawStatus,
    errorCode,
    isProcessing,
    isFailed,
    isSubLocked,
    isReady,
    progress,
    stage,
    error,
    pageCount,
    pagesProcessed,
    chunksTotal,
    chunksDone,
  };
}

function formatStageLabel(
  proc: ReturnType<typeof getNoteProcessing>,
): string {
  if (proc.status === "QUEUED" || proc.stage === "queued") {
    return "Queued for AI summarization...";
  }
  switch (proc.stage) {
    case "uploading":
      return "Uploading & preparing document...";
    case "extracting":
      return "Extracting text from document...";
    case "ocr":
      return proc.pageCount
        ? `Reading pages with Vision OCR (${proc.pagesProcessed} / ${proc.pageCount})...`
        : "Reading scanned pages with Vision OCR...";
    case "summarizing":
      return proc.chunksTotal > 0
        ? `AI summarizing sections (${proc.chunksDone} / ${proc.chunksTotal})...`
        : "AI summarizing your note...";
    case "finalizing":
      return "Finalizing summary & key topics...";
    default:
      return "AI is summarizing your note...";
  }
}

function StudentAcademicsContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const user = useWebAuthStore((s) => s.user);
  const userId = user?.id || "";

  const { badgeTextFor } = usePremiumStudyAccess();
  const [mainTab, setMainTab] = useState<"NOTES" | "QUIZZES">("NOTES");
  const [noteSearch, setNoteSearch] = useState("");
  const [noteSort, setNoteSort] = useState<"newest" | "oldest" | "alphabetical">("newest");
  const [quizSearch, setQuizSearch] = useState("");
  const [quizSort, setQuizSort] = useState<"newest" | "oldest" | "alphabetical">("newest");
  const [showDocViewer, setShowDocViewer] = useState(false);
  const [openTopicIdx, setOpenTopicIdx] = useState<number | null>(0);

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Selected note workspace
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [noteSubTab, setNoteSubTab] = useState<
    "SUMMARY" | "FLASHCARDS" | "FORMULAS" | "ASK"
  >("SUMMARY");
  const [summaryFormat, setSummaryFormat] = useState<
    "quick" | "detailed" | "simple" | "original"
  >("quick");
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Ask Note AI state
  const [askInput, setAskInput] = useState("");
  const [askHistory, setAskHistory] = useState<
    Array<
      AskNoteMessage & {
        citations?: { pageStart: number; pageEnd: number }[];
        followUps?: string[];
      }
    >
  >([]);
  const [noteChatCounts, setNoteChatCounts] = useState<Record<string, number>>({});
  const [asking, setAsking] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  // Active Quiz Runner state
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [quizPhase, setQuizPhase] = useState<"INTRO" | "ACTIVE" | "DONE">("INTRO");
  const [quizIndex, setQuizIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [quizStartedAt, setQuizStartedAt] = useState<number>(0);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ["web", "notes", userId],
    queryFn: () => studentNotesApi.list(userId),
    enabled: Boolean(userId),
    refetchInterval: (query) => {
      const list = (query.state.data as NoteRow[] | undefined) || [];
      // Fallback only: the shell's note:progress socket updates this cache live.
      return list.some((n) => getNoteProcessing(n).isProcessing)
        ? 15_000
        : false;
    },
  });

  const { data: quizzes = [], isLoading: quizzesLoading } = useQuery({
    queryKey: ["web", "quizzes", userId],
    queryFn: () => studentNotesApi.listQuizzes(userId),
    enabled: Boolean(userId),
  });

  const { data: uploadPolicy } = useQuery({
    queryKey: ["web", "notes", "policy"],
    queryFn: () => studentNotesApi.getUploadPolicy(),
    enabled: Boolean(userId),
  });

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    const base = notes.filter((n) =>
      !q
        ? true
        : String(n.title || "").toLowerCase().includes(q) ||
          String(n.courseCode || n.course_code || "").toLowerCase().includes(q),
    );
    return [...base].sort((a, b) => {
      if (noteSort === "alphabetical") {
        return String(a.title || "").localeCompare(String(b.title || ""));
      }
      const ta = new Date(a.createdAt || a.created_at || 0).getTime();
      const tb = new Date(b.createdAt || b.created_at || 0).getTime();
      return noteSort === "oldest" ? ta - tb : tb - ta;
    });
  }, [notes, noteSearch, noteSort]);

  const noteQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase();
    const base = quizzes.filter((qz) => {
      const m = String(qz.mode || "").toUpperCase();
      if (m === "EXAM_TRACK") return false;
      return !q ? true : String(qz.title || "").toLowerCase().includes(q);
    });
    return [...base].sort((a, b) => {
      if (quizSort === "alphabetical") {
        return String(a.title || "").localeCompare(String(b.title || ""));
      }
      const ta = new Date(a.createdAt || a.created_at || 0).getTime();
      const tb = new Date(b.createdAt || b.created_at || 0).getTime();
      return quizSort === "oldest" ? ta - tb : tb - ta;
    });
  }, [quizzes, quizSearch, quizSort]);

  const { data: scoreHistory } = useQuery({
    queryKey: ["web", "quizzes", "history"],
    queryFn: () => studentNotesApi.scoreHistory(),
    enabled: Boolean(userId) && mainTab === "QUIZZES",
  });

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || notes[0] || null,
    [notes, activeNoteId],
  );
  const activeNoteProc = useMemo(() => getNoteProcessing(activeNote), [activeNote]);

  const selectNote = (id: string) => {
    setActiveNoteId(id);
    setCardIndex(0);
    setCardFlipped(false);
    setShowDocViewer(false);
    if (!userId) return;
    try {
      localStorage.setItem(`studentspark_academics_last_note_${userId}`, id);
    } catch {
      // Ignore storage errors
    }
  };

  const selectNoteSubTab = (tab: "SUMMARY" | "FLASHCARDS" | "FORMULAS" | "ASK") => {
    setNoteSubTab(tab);
    if (!userId) return;
    try {
      localStorage.setItem(`studentspark_academics_last_subtab_${userId}`, tab);
    } catch {
      // Ignore storage errors
    }
  };

  const updateAskHistory = (noteId: string, next: typeof askHistory) => {
    setAskHistory(next);
    setNoteChatCounts((prev) => ({ ...prev, [noteId]: next.length }));
    if (!userId || !noteId) return;
    try {
      localStorage.setItem(
        `studentspark_asknote_${userId}_${noteId}`,
        JSON.stringify(next.slice(-50)),
      );
    } catch {
      // Ignore quota errors
    }
  };

  // Restore last opened note once notes arrive
  useEffect(() => {
    if (!userId || notes.length === 0) return;
    if (activeNoteId && notes.some((n) => n.id === activeNoteId)) return;
    try {
      const savedId = localStorage.getItem(`studentspark_academics_last_note_${userId}`);
      if (savedId && notes.some((n) => n.id === savedId)) {
        setActiveNoteId(savedId);
        return;
      }
    } catch {
      // Ignore storage errors
    }
    setActiveNoteId(notes[0].id);
  }, [notes, activeNoteId, userId]);

  // Restore last opened note sub-tab (e.g. ASK, SUMMARY) on mount without overwriting
  useEffect(() => {
    if (!userId) return;
    try {
      const savedSubTab = localStorage.getItem(`studentspark_academics_last_subtab_${userId}`);
      if (
        savedSubTab === "SUMMARY" ||
        savedSubTab === "FLASHCARDS" ||
        savedSubTab === "FORMULAS" ||
        savedSubTab === "ASK"
      ) {
        setNoteSubTab(savedSubTab);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userId]);

  // Compute saved chat counts across all uploaded notes
  useEffect(() => {
    if (!userId || notes.length === 0) return;
    const counts: Record<string, number> = {};
    for (const n of notes) {
      try {
        const raw = localStorage.getItem(`studentspark_asknote_${userId}_${n.id}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) counts[n.id] = parsed.length;
        }
      } catch {
        // Ignore storage errors
      }
    }
    setNoteChatCounts(counts);
  }, [userId, notes]);

  // Load saved Ask Note AI messages whenever active note changes (zero mount-wipe risk)
  const askStorageKey = useMemo(
    () => (userId && activeNote?.id ? `studentspark_asknote_${userId}_${activeNote.id}` : ""),
    [userId, activeNote?.id],
  );

  useEffect(() => {
    if (!askStorageKey) {
      setAskHistory([]);
      return;
    }
    try {
      const raw = localStorage.getItem(askStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setAskHistory(Array.isArray(parsed) ? parsed : []);
      } else {
        setAskHistory([]);
      }
    } catch {
      setAskHistory([]);
    }
  }, [askStorageKey]);

  const {
    data: studyPackRes,
    isLoading: packLoading,
    refetch: refetchPack,
  } = useQuery({
    queryKey: ["web", "note-pack", activeNote?.id],
    queryFn: () => studentNotesApi.fetchStudyPack(activeNote!.id),
    enabled: Boolean(activeNote?.id && activeNoteProc.isReady),
  });

  const { data: activeQuizDetail } = useQuery({
    queryKey: ["web", "quiz-detail", activeQuizId],
    queryFn: () => studentNotesApi.getQuiz(activeQuizId!),
    enabled: Boolean(activeQuizId),
  });

  const quizQuestions: any[] = activeQuizDetail?.quiz_data?.questions || [];

  useEffect(() => {
    if (quizPhase !== "ACTIVE" || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      void handleFinishQuiz();
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizPhase, secondsLeft]);

  const [lastUploadedName, setLastUploadedName] = useState<string | null>(null);

  const handleUploadNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !userId) {
      toast.error("Choose a PDF or image file first.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const res = await uploadNoteWithProgress({
        file: selectedFile,
        title: uploadTitle.trim() || selectedFile.name.replace(/\.[^.]+$/, ""),
        userId,
        onProgress: setUploadProgress,
      });
      toast.success("Note uploaded! AI is summarizing it in the background.");
      setLastUploadedName(selectedFile.name);
      setSelectedFile(null);
      setUploadTitle("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await queryClient.invalidateQueries({ queryKey: ["web", "notes", userId] });
      if (res.noteId) selectNote(res.noteId);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleCreatePack = async (regenerate = false) => {
    if (!activeNote) return;
    try {
      toast.info("Generating AI Study Pack (summaries, flashcards, formulas)...");
      await studentNotesApi.createStudyPack(activeNote.id, regenerate);
      await refetchPack();
      toast.success("Study Pack ready!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleAskNote = async (questionOverride?: string) => {
    if (!activeNote) return;
    const targetNoteId = activeNote.id;
    const q = (questionOverride ?? askInput).trim();
    if (!q) return;
    if (!questionOverride) setAskInput("");

    const nextHistory = [...askHistory, { role: "user" as const, content: q }];
    updateAskHistory(targetNoteId, nextHistory);
    setAsking(true);

    try {
      const res = await studentNotesApi.askNote(
        targetNoteId,
        q,
        nextHistory.map(({ role, content }) => ({ role, content })),
      );
      updateAskHistory(targetNoteId, [
        ...nextHistory,
        {
          role: "assistant",
          content: res.answer,
          citations: res.citations,
          followUps: res.followUps,
        },
      ]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!activeNote) return;
    setGeneratingQuiz(true);
    try {
      const res = await studentNotesApi.generateQuiz(activeNote.id, true);
      toast.success(res.message || "Quiz generated!");
      await queryClient.invalidateQueries({ queryKey: ["web", "quizzes", userId] });
      if (res.quiz?.id) {
        openQuizRunner(res.quiz.id);
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const openQuizRunner = (quizId: string) => {
    setMainTab("QUIZZES");
    setActiveQuizId(quizId);
    setQuizPhase("INTRO");
    setQuizIndex(0);
    setAnswers({});
    setSecondsLeft(null);
  };

  // Notification links: /app/academics?noteId=… or ?quizId=… open that note / quiz directly.
  const linkNoteId = searchParams.get("noteId");
  const linkQuizId = searchParams.get("quizId");
  const linkedRef = useRef("");
  useEffect(() => {
    const sig = `${linkNoteId || ""}:${linkQuizId || ""}`;
    if (sig === ":" || linkedRef.current === sig || !userId) return;
    linkedRef.current = sig;
    if (linkQuizId) {
      openQuizRunner(linkQuizId);
    } else if (linkNoteId) {
      setMainTab("NOTES");
      selectNote(linkNoteId);
    }
    // Kept-alive page (cacheComponents): forget the link when hidden so the same link works again.
    return () => {
      linkedRef.current = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkNoteId, linkQuizId, userId]);

  const handleStartQuiz = async (timed: boolean) => {
    if (!activeQuizId) return;
    if (timed) {
      try {
        const res = await studentNotesApi.startTimedExam(activeQuizId);
        setSecondsLeft(res.timeLimit || quizQuestions.length * 45);
      } catch (err) {
        toast.error(extractWebApiError(err));
        return;
      }
    } else {
      setSecondsLeft(null);
    }
    setQuizStartedAt(Date.now());
    setQuizIndex(0);
    setAnswers({});
    setQuizPhase("ACTIVE");
  };

  const handleFinishQuiz = async () => {
    if (!activeQuizId || submittingQuiz || quizQuestions.length === 0) {
      setQuizPhase("DONE");
      return;
    }
    setSubmittingQuiz(true);
    try {
      let correctCount = 0;
      let totalMarks = 0;
      let totalPossibleMarks = 0;
      const answerArray = quizQuestions.map((q, idx) => {
        const ans = answers[idx] ?? null;
        const marks = Number(q?.marks || 1);
        totalPossibleMarks += marks;
        if (isQuestionCorrect(q, ans)) {
          correctCount += 1;
          totalMarks += marks;
        }
        return ans;
      });
      const percentage =
        totalPossibleMarks > 0
          ? Math.round((totalMarks / totalPossibleMarks) * 100)
          : 0;
      const timeSpentSeconds = quizStartedAt
        ? Math.round((Date.now() - quizStartedAt) / 1000)
        : undefined;

      await studentNotesApi.submitQuizScore(activeQuizId, {
        percentage,
        totalMarks,
        totalPossibleMarks,
        correctCount,
        answers: answerArray,
        timeSpentSeconds,
      });
      setQuizPhase("DONE");
      await queryClient.invalidateQueries({ queryKey: ["web", "quizzes", userId] });
      await queryClient.invalidateQueries({ queryKey: ["web", "quizzes", "history"] });
      toast.success(`Submitted! Score: ${percentage}%`);
    } catch (err) {
      toast.error(extractWebApiError(err));
      setQuizPhase("DONE");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleRetryMistakes = async (quizId: string) => {
    try {
      const res = await studentNotesApi.retryMistakes(quizId);
      await queryClient.invalidateQueries({ queryKey: ["web", "quizzes", userId] });
      if (res.quiz?.id) openQuizRunner(res.quiz.id);
      toast.success("Mistakes drill created!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const pack = studyPackRes?.pack;
  const activeSummaryText =
    summaryFormat === "original"
      ? activeNote?.summary || activeNote?.ai_summary || ""
      : pack?.formats?.[summaryFormat] ||
        activeNote?.summary ||
        activeNote?.ai_summary ||
        "";
  const keyTopics: Array<{ id?: number; topic: string; explanation?: string }> =
    Array.isArray(activeNote?.lists_of_topic) ? activeNote.lists_of_topic : [];
  const activeFileUrl = activeNote?.fileUrl || activeNote?.file_url || "";
  const isPdfNote =
    String(activeNote?.mimeType || "").toLowerCase().includes("pdf") ||
    activeFileUrl.toLowerCase().includes(".pdf");
  const flashcards = pack?.flashcards || [];
  const currentCard = flashcards[cardIndex] || null;

  const handleShareNote = async () => {
    if (!activeNote) return;
    const text = `${activeNote.title}\n\n${(activeSummaryText || "").slice(0, 600)}${
      (activeSummaryText || "").length > 600 ? "..." : ""
    }`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: activeNote.title, text });
      } else if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        toast.success("Note summary copied to clipboard!");
      }
    } catch {
      // User canceled share
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Mode Switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            AI Study Studio &amp; Quizzes
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload notes or textbooks, study with flashcards &amp; TTS audio, ask AI, and take timed quizzes.
          </p>
        </div>

        <div data-tour="study-tabs" className="flex items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
          <button
            type="button"
            onClick={() => setMainTab("NOTES")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              mainTab === "NOTES"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Notes &amp; AI Studio ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setMainTab("QUIZZES")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
              mainTab === "QUIZZES"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Quizzes ({noteQuizzes.length})
          </button>
        </div>
      </div>

      {mainTab === "NOTES" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Upload + Notes List */}
          <div className="lg:col-span-4 space-y-4">
            <form
              data-tour="study-upload"
              onSubmit={handleUploadNote}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-xs space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Upload className="h-4 w-4 text-indigo-500" />
                Upload PDF or Textbook Photo
              </div>
              <input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Note title (optional)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/*"
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setLastUploadedName(null);
                }}
                className="hidden"
              />
              {selectedFile ? (
                // The chosen file, clearly visible (name, size, remove).
                <div className="flex items-center gap-3 rounded-xl border-2 border-indigo-400/60 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2.5">
                  <Upload className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white" title={selectedFile.name}>
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB · ready to upload
                    </p>
                  </div>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 px-3 py-4 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 cursor-pointer"
                >
                  <Upload className="h-4 w-4 text-indigo-500" />
                  Choose a PDF or photo
                </button>
              )}
              {lastUploadedName && !selectedFile && !uploading && (
                <p className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Uploaded “{lastUploadedName}”. The AI is summarizing it now; it appears in Your Notes below.
                </p>
              )}
              {uploading && (
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">{uploadProgress}% uploaded</p>
                </div>
              )}
              <button
                data-tour="study-upload-submit"
                type="submit"
                disabled={uploading || !selectedFile}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Upload & Summarize"}
              </button>
              {uploadPolicy && (
                <p className="text-[10px] leading-relaxed text-slate-400">
                  Max {uploadPolicy.maxUploadMb} MB · Up to {uploadPolicy.maxPages} pages
                  {uploadPolicy.requireSubscriptionForLargeNotes && !uploadPolicy.isSubscribed
                    ? ` (Free cap: ${uploadPolicy.largeNotePageThreshold} pages)`
                    : ""}
                </p>
              )}
            </form>

            <div data-tour="study-notes-list" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your Notes ({filteredNotes.length})
                </p>
                <select
                  value={noteSort}
                  onChange={(e) => setNoteSort(e.target.value as any)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="alphabetical">A – Z</option>
                </select>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search notes..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {notesLoading ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Loading notes...
                </p>
              ) : filteredNotes.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  {noteSearch.trim()
                    ? "No notes match your search."
                    : "Upload your first PDF or handwritten note image above."}
                </p>
              ) : (
                <div className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
                  {filteredNotes.map((n) => {
                    const selected = activeNote?.id === n.id;
                    const proc = getNoteProcessing(n);
                    return (
                      <div
                        key={n.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                          selected
                            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                            : "border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectNote(n.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {n.title}
                            </p>
                            {(noteChatCounts[n.id] ?? 0) > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                <MessageSquare className="h-2.5 w-2.5" />
                                {noteChatCounts[n.id]}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 space-y-1">
                            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              {proc.isProcessing ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  AI Summarizing · {proc.progress}%
                                </span>
                              ) : proc.isSubLocked ? (
                                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                                  <Lock className="h-3 w-3" />
                                  Plan Required
                                </span>
                              ) : proc.isFailed ? (
                                <span className="text-rose-500 font-semibold">Failed</span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Ready
                                </span>
                              )}
                            </p>
                            {proc.isProcessing && (
                              <div className="h-1 w-full overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950/60">
                                <div
                                  className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                                  style={{ width: `${Math.max(8, proc.progress)}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1">
                          {proc.isFailed && (
                            <button
                              type="button"
                              onClick={async () => {
                                await studentNotesApi.retry(n.id);
                                void queryClient.invalidateQueries({
                                  queryKey: ["web", "notes", userId],
                                });
                              }}
                              className="rounded-lg p-1.5 text-amber-500 hover:bg-amber-500/10"
                              title="Retry processing"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await studentNotesApi.delete(n.id);
                              if (activeNoteId === n.id) setActiveNoteId(null);
                              void queryClient.invalidateQueries({
                                queryKey: ["web", "notes", userId],
                              });
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                            title="Delete note"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Note Study Workspace */}
          <div data-tour="study-workspace" className="lg:col-span-8">
            {!activeNote ? (
              <div className="flex min-h-[340px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                <BookOpen className="h-10 w-10 text-indigo-400" />
                <p className="mt-3 text-sm font-bold">Select or Upload a Note</p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Your summaries, AI flashcards, formula sheets, audio player, and Ask Note chat appear here.
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-extrabold text-slate-900 dark:text-white">
                      {activeNote.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                      {activeNoteProc.isProcessing ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 font-bold text-indigo-700 dark:text-indigo-300">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          AI Summarizing · {activeNoteProc.progress}%
                        </span>
                      ) : activeNoteProc.isFailed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-600 dark:text-rose-300">
                          Summarization Failed
                        </span>
                      ) : activeNoteProc.isSubLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                          <Lock className="h-3 w-3" />
                          Plan Required
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Ready
                        </span>
                      )}
                      {activeNoteProc.pageCount ? (
                        <span className="text-slate-500">
                          {activeNoteProc.pageCount} pages
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeFileUrl && (
                      <button
                        type="button"
                        onClick={() => setShowDocViewer((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5 text-indigo-500" />
                        {showDocViewer ? "Hide Document" : "View Source"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleShareNote()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      disabled={!activeNoteProc.isReady}
                      title={!activeNoteProc.isReady ? "Wait for AI summarization to finish first" : undefined}
                      onClick={() => void handleCreatePack(Boolean(pack))}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{pack ? "Regenerate Pack" : "Build Study Pack"}</span>
                      {badgeTextFor("study_pack") && (
                        <PremiumLimitBadge text={badgeTextFor("study_pack")!} />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={generatingQuiz || !activeNoteProc.isReady}
                      title={!activeNoteProc.isReady ? "Wait for AI summarization to finish first" : undefined}
                      onClick={handleGenerateQuiz}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      {generatingQuiz ? "Generating..." : "Create Quiz"}
                    </button>
                  </div>
                </div>

                {activeNoteProc.isProcessing && (
                  <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-indigo-800 dark:text-indigo-200">
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>{formatStageLabel(activeNoteProc)}</span>
                      </div>
                      <span className="font-mono font-extrabold text-indigo-600 dark:text-indigo-300">
                        {activeNoteProc.progress}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 transition-all duration-300"
                        style={{ width: `${Math.max(6, activeNoteProc.progress)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                      Updating live automatically — your summary, key topics, Study Pack &amp; Quiz buttons will unlock as soon as this completes.
                    </p>
                  </div>
                )}

                {activeNoteProc.isFailed && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 p-4 text-xs">
                    <div className="space-y-0.5 text-rose-800 dark:text-rose-200">
                      <p className="font-bold">AI Summarization Failed</p>
                      <p className="text-[11px] opacity-90">
                        {activeNoteProc.error || "Could not process this document right now. You can retry without re-uploading."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await studentNotesApi.retry(activeNote.id);
                          toast.success("Retrying AI summarization...");
                          void queryClient.invalidateQueries({ queryKey: ["web", "notes", userId] });
                        } catch (err) {
                          toast.error(extractWebApiError(err));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 font-bold text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Summarization
                    </button>
                  </div>
                )}

                {activeNoteProc.isSubLocked && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-4 text-xs">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>
                        This document exceeded the free-tier note processing allowance. Upgrade your plan to unlock AI summarization.
                      </span>
                    </div>
                    <Link
                      href="/app/profile?tab=PLANS"
                      className="rounded-xl bg-amber-600 px-3.5 py-1.5 font-bold text-white hover:bg-amber-500"
                    >
                      Upgrade Plan
                    </Link>
                  </div>
                )}

                {showDocViewer && activeFileUrl && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950">
                    <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs">
                      <span className="font-bold text-slate-600 dark:text-slate-300">
                        Source Document Preview
                      </span>
                      <a
                        href={activeFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-indigo-600 hover:underline"
                      >
                        Open in New Tab
                      </a>
                    </div>
                    {isPdfNote ? (
                      <iframe
                        src={activeFileUrl}
                        title={activeNote.title}
                        className="w-full h-[420px] bg-white"
                      />
                    ) : (
                      <div className="max-h-[420px] overflow-auto flex justify-center p-3">
                        <img
                          src={activeFileUrl}
                          alt={activeNote.title}
                          className="max-w-full rounded-xl object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Responsive Horizontal Scrollable Sub-Tabs */}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {[
                    { id: "SUMMARY" as const, label: "Summary & Audio", icon: FileText },
                    { id: "FLASHCARDS" as const, label: `Flashcards (${flashcards.length})`, icon: Layers },
                    { id: "FORMULAS" as const, label: "Formulas & Terms", icon: BookOpen },
                    {
                      id: "ASK" as const,
                      label: askHistory.length > 0 ? `Ask Note AI (${askHistory.length})` : "Ask Note AI",
                      icon: MessageSquare,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = noteSubTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => selectNoteSubTab(tab.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {noteSubTab === "SUMMARY" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {(["quick", "detailed", "simple", "original"] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setSummaryFormat(fmt)}
                          disabled={fmt !== "original" && !pack}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize cursor-pointer disabled:opacity-40 ${
                            summaryFormat === fmt
                              ? "bg-violet-600 text-white"
                              : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {fmt} Summary
                        </button>
                      ))}
                    </div>

                    <StudyAudioPlayer
                      text={activeSummaryText}
                      title={`Listen · ${activeNote.title}`}
                    />

                    {activeNoteProc.isProcessing ? (
                      <div className="py-10 text-center space-y-2 text-xs text-slate-500">
                        <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-500" />
                        <p className="font-bold text-slate-700 dark:text-slate-200">
                          {formatStageLabel(activeNoteProc)}
                        </p>
                        <p>Your AI summary will appear here automatically once complete.</p>
                      </div>
                    ) : activeNoteProc.isFailed ? (
                      <div className="py-10 text-center text-xs text-rose-500 font-semibold">
                        AI summarization failed. Use the Retry Summarization button above to try again.
                      </div>
                    ) : packLoading ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Loading study pack...
                      </p>
                    ) : activeSummaryText ? (
                      <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 sm:p-5 text-sm text-slate-800 dark:text-slate-200">
                        <SimpleMarkdown content={activeSummaryText} />
                      </div>
                    ) : (
                      <div className="py-10 text-center text-xs text-slate-500">
                        Click &apos;Build Study Pack&apos; above to generate summaries.
                      </div>
                    )}

                    {keyTopics.length > 0 && (
                      <div className="space-y-2 pt-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Key Topics ({keyTopics.length})
                        </p>
                        <div className="space-y-2">
                          {keyTopics.map((kt, idx) => {
                            const expanded = openTopicIdx === idx;
                            return (
                              <div
                                key={`${kt.topic}-${idx}`}
                                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 overflow-hidden text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => setOpenTopicIdx(expanded ? null : idx)}
                                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left font-bold cursor-pointer"
                                >
                                  <span>
                                    {idx + 1}. {kt.topic}
                                  </span>
                                  {expanded ? (
                                    <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                                  )}
                                </button>
                                {expanded && (
                                  <div className="border-t border-slate-200/70 dark:border-slate-800 px-4 py-3 space-y-3">
                                    {kt.explanation ? (
                                      <SimpleMarkdown content={kt.explanation} />
                                    ) : (
                                      <p className="text-slate-500">No summary snippet extracted.</p>
                                    )}
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <StudyAudioPlayer
                                        text={`${kt.topic}. ${kt.explanation || ""}`}
                                        title={`Listen · ${kt.topic}`}
                                      />
                                      <Link
                                        href={`/app/ai-tutor?noteId=${encodeURIComponent(activeNote.id)}&topic=${encodeURIComponent(kt.topic)}`}
                                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600/10 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600/20"
                                      >
                                        <Sparkles className="h-3.5 w-3.5" />
                                        Ask AI Tutor
                                      </Link>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {noteSubTab === "FLASHCARDS" && (
                  <div className="space-y-4">
                    {flashcards.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        No flashcards yet. Click <strong>Build Study Pack</strong> above!
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setCardFlipped((f) => !f)}
                          className="w-full min-h-[210px] rounded-3xl border-2 border-indigo-200 dark:border-indigo-500/40 bg-gradient-to-br from-indigo-50/80 to-violet-50/80 dark:from-slate-950 dark:to-indigo-950/40 p-6 text-center shadow-sm transition-all cursor-pointer flex flex-col items-center justify-center"
                        >
                          <span className="rounded-full bg-indigo-600/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                            {cardFlipped ? "Answer" : `Question · ${currentCard?.topic || "Flashcard"}`}
                          </span>
                          <p className="mt-4 text-base sm:text-lg font-bold text-slate-900 dark:text-white max-w-xl">
                            {cardFlipped ? currentCard?.back : currentCard?.front}
                          </p>
                          <p className="mt-4 text-[11px] text-slate-400">
                            Tap card to flip
                          </p>
                        </button>

                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            disabled={cardIndex === 0}
                            onClick={() => {
                              setCardIndex((i) => i - 1);
                              setCardFlipped(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Prev
                          </button>
                          <span className="font-mono text-xs font-bold text-slate-500">
                            {cardIndex + 1} / {flashcards.length}
                          </span>
                          <button
                            type="button"
                            disabled={cardIndex >= flashcards.length - 1}
                            onClick={() => {
                              setCardIndex((i) => i + 1);
                              setCardFlipped(false);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
                          >
                            Next
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {noteSubTab === "FORMULAS" && (
                  <div className="space-y-5">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Formula Sheet
                      </h3>
                      {(pack?.formulaSheet || []).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No formulas extracted yet. Build Study Pack to populate.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {pack!.formulaSheet.map((f, idx) => (
                            <div
                              key={idx}
                              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 text-xs"
                            >
                              <p className="font-bold text-indigo-600 dark:text-indigo-400">
                                {f.name}
                              </p>
                              <p className="mt-1 font-mono font-semibold text-slate-900 dark:text-white">
                                {f.formula}
                              </p>
                              <p className="mt-1 text-slate-500">{f.meaning}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Key Terms
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(pack?.keyTerms || []).map((k, idx) => (
                          <div
                            key={idx}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs"
                          >
                            <p className="font-bold text-slate-900 dark:text-white">
                              {k.term}
                            </p>
                            <p className="mt-1 text-slate-500 dark:text-slate-400">
                              {k.definition}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {noteSubTab === "ASK" && (
                  <div className="space-y-4">
                    {(badgeTextFor("ask_note") || askHistory.length > 0) && (
                      <div className="flex items-center justify-end gap-2">
                        {badgeTextFor("ask_note") && (
                          <PremiumLimitBadge text={badgeTextFor("ask_note")!} />
                        )}
                        {askHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => updateAskHistory(activeNote.id, [])}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-500 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            Clear Chat
                          </button>
                        )}
                      </div>
                    )}
                    <div className="max-h-[360px] space-y-3 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
                      {askHistory.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-400">
                          Ask anything about <strong>{activeNote.title}</strong> — AI answers directly from your note with page citations.
                        </p>
                      ) : (
                        askHistory.map((msg, idx) => (
                          <div
                            key={idx}
                            className={`flex flex-col ${
                              msg.role === "user" ? "items-end" : "items-start"
                            }`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                                msg.role === "user"
                                  ? "bg-indigo-600 text-white whitespace-pre-wrap"
                                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              {msg.role === "assistant" ? (
                                <SimpleMarkdown content={msg.content} />
                              ) : (
                                msg.content
                              )}
                            </div>
                            {msg.citations && msg.citations.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {msg.citations.map((c, ci) => (
                                  <span
                                    key={ci}
                                    className="rounded-md bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                                  >
                                    p.{c.pageStart}
                                    {c.pageEnd && c.pageEnd !== c.pageStart ? `–${c.pageEnd}` : ""}
                                  </span>
                                ))}
                              </div>
                            )}
                            {msg.followUps && msg.followUps.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {msg.followUps.map((f, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => void handleAskNote(f)}
                                    className="rounded-lg border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                                  >
                                    {f}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                      {asking && (
                        <p className="text-xs text-indigo-500 font-semibold">
                          AI Tutor is thinking...
                        </p>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAskNote();
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={askInput}
                        onChange={(e) => setAskInput(e.target.value)}
                        placeholder="Ask a question about this note..."
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={asking || !askInput.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Ask
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Quizzes Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-4">
            {scoreHistory && (
              <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-4 text-xs">
                <p className="font-bold text-indigo-900 dark:text-indigo-200">
                  Average Quiz Score
                </p>
                <p className="mt-1 text-2xl font-extrabold text-indigo-600 dark:text-indigo-300">
                  {scoreHistory.average !== null ? `${scoreHistory.average}%` : "—"}
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your Quizzes ({noteQuizzes.length})
                </p>
                <select
                  value={quizSort}
                  onChange={(e) => setQuizSort(e.target.value as any)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="alphabetical">A – Z</option>
                </select>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Search quizzes..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {quizzesLoading ? (
                <p className="py-8 text-center text-xs text-slate-400">Loading quizzes...</p>
              ) : noteQuizzes.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  {quizSearch.trim()
                    ? "No quizzes match your search."
                    : "Generate a quiz from any note in Notes & AI Studio."}
                </p>
              ) : (
                <div className="max-h-[480px] space-y-1.5 overflow-y-auto pr-1">
                  {noteQuizzes.map((qz: NoteQuizRow) => (
                    <button
                      key={qz.id}
                      type="button"
                      onClick={() => openQuizRunner(qz.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        activeQuizId === qz.id
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                          : "border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {qz.title}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{qz.mode || "PRACTICE"}</span>
                        {typeof qz.percentage === "number" && (
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {qz.percentage}%
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-8">
            {!activeQuizId || !activeQuizDetail ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
                <HelpCircle className="h-10 w-10 text-indigo-400" />
                <p className="mt-3 text-sm font-bold">Select a Quiz to Begin</p>
              </div>
            ) : quizPhase === "INTRO" ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 shadow-xs space-y-5">
                <h2 className="text-xl font-extrabold">{activeQuizDetail.title}</h2>
                <p className="text-xs text-slate-500">
                  {quizQuestions.length} questions · Practice freely or start a timed exam.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void handleStartQuiz(false)}
                    className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    Start Practice Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartQuiz(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Start Timed Exam
                  </button>
                  {badgeTextFor("timed_exam") && (
                    <PremiumLimitBadge text={badgeTextFor("timed_exam")!} />
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRetryMistakes(activeQuizId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Mistakes
                  </button>
                </div>
              </div>
            ) : quizPhase === "ACTIVE" ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-5">
                <AntiCheatGuard
                  active={secondsLeft !== null}
                  label="Timed Quiz Proctoring"
                  maxViolations={3}
                  onMaxViolations={() => void handleFinishQuiz()}
                />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-500">
                    Question {quizIndex + 1} / {quizQuestions.length}
                  </span>
                  {secondsLeft !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1 font-mono text-xs font-bold text-rose-600">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.floor(secondsLeft / 60)}:
                      {String(secondsLeft % 60).padStart(2, "0")}
                    </span>
                  )}
                </div>

                {quizQuestions[quizIndex] && (
                  <div className="space-y-4">
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {quizQuestions[quizIndex].question}
                    </p>

                    {String(quizQuestions[quizIndex].type || "MCQ").toUpperCase() === "FILL" ? (
                      <input
                        value={answers[quizIndex] || ""}
                        onChange={(e) =>
                          setAnswers({ ...answers, [quizIndex]: e.target.value })
                        }
                        placeholder="Type your answer..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm"
                      />
                    ) : (
                      <div className="space-y-2">
                        {(
                          quizQuestions[quizIndex].options ||
                          (String(quizQuestions[quizIndex].type).toUpperCase() === "TRUE_FALSE"
                            ? ["True", "False"]
                            : [])
                        ).map((opt: string) => {
                          const picked = answers[quizIndex] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setAnswers({ ...answers, [quizIndex]: opt })
                              }
                              className={`w-full rounded-xl border px-4 py-3 text-left text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                                picked
                                  ? "border-indigo-600 bg-indigo-600/10 text-indigo-700 dark:text-indigo-200 font-bold"
                                  : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={quizIndex === 0}
                    onClick={() => setQuizIndex((i) => i - 1)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  {quizIndex < quizQuestions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setQuizIndex((i) => i + 1)}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Next
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submittingQuiz}
                      onClick={() => void handleFinishQuiz()}
                      className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      {submittingQuiz ? "Submitting..." : "Submit Quiz"}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold">Quiz Breakdown</h2>
                  <button
                    type="button"
                    onClick={() => setQuizPhase("INTRO")}
                    className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Retake / Review
                  </button>
                </div>

                <div className="space-y-3">
                  {quizQuestions.map((q, idx) => {
                    const userAns = answers[idx];
                    const ok = isQuestionCorrect(q, userAns);
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1.5"
                      >
                        <div className="flex items-start gap-2">
                          {ok ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                          )}
                          <p className="font-bold text-slate-900 dark:text-white">
                            {idx + 1}. {q.question}
                          </p>
                        </div>
                        <p className="text-slate-500">
                          Your answer: <strong>{userAns || "Skipped"}</strong> · Correct:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {q.correct_answer}
                          </strong>
                        </p>
                        {q.explanation && (
                          <p className="rounded-lg bg-slate-50 dark:bg-slate-950 p-2 text-slate-600 dark:text-slate-300">
                            {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentAcademicsPage() {
  return (
    <Suspense
      fallback={<div className="flex min-h-[300px] items-center justify-center text-xs text-slate-500">Loading your notes...</div>}
    >
      <StudentAcademicsContent />
    </Suspense>
  );
}
