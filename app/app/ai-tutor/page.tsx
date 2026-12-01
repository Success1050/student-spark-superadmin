"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  Bot,
  FileText,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { studentNotesApi } from "@/lib/api/student-core.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { EXAM_LOCK_STORAGE_KEY } from "@/components/security/AntiCheatGuard";
import { StudyAudioPlayer } from "@/components/study/StudyAudioPlayer";
import { SimpleMarkdown } from "@/components/study/SimpleMarkdown";
import { usePremiumStudyAccess } from "@/hooks/useEntitlements";
import { PremiumLimitBadge } from "@/components/entitlements/EnforcementModals";

type TutorMode =
  | "GENERAL"
  | "EXPLAIN_SIMPLE"
  | "DEEP_DIVE"
  | "TEST_ME"
  | "EXAM_TIPS";

const MODES: Array<{
  id: TutorMode;
  label: string;
  hint: string;
  autoPrompt: string;
}> = [
  {
    id: "GENERAL",
    label: "General Tutor",
    hint: "Balanced explanations & guidance",
    autoPrompt: "Give me a clear overview and key takeaways for this topic.",
  },
  {
    id: "EXPLAIN_SIMPLE",
    label: "Explain Simply",
    hint: "ELI5 step-by-step clarity",
    autoPrompt: "Explain this simply step-by-step using everyday analogies.",
  },
  {
    id: "DEEP_DIVE",
    label: "Deep Dive",
    hint: "Detailed theory & derivations",
    autoPrompt: "Give me a rigorous deep-dive with definitions, mechanisms, and examples.",
  },
  {
    id: "TEST_ME",
    label: "Quiz Me",
    hint: "Interactive practice questions",
    autoPrompt: "Quiz me with 3 targeted practice questions on this topic (wait for my answers before revealing).",
  },
  {
    id: "EXAM_TIPS",
    label: "Exam Tips",
    hint: "Common traps & marking points",
    autoPrompt: "Share high-yield exam tips, common traps, and marking scheme keywords for this topic.",
  },
];

type ChatMsg = {
  role: "user" | "assistant";
  content: string;
  followUps?: string[];
};

function AiTutorContent() {
  const user = useWebAuthStore((s) => s.user);
  const userId = user?.id || "";
  const searchParams = useSearchParams();
  const { badgeTextFor } = usePremiumStudyAccess();

  const [mode, setMode] = useState<TutorMode>("GENERAL");
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");
  const [customContext, setCustomContext] = useState("");
  const [uploadedFileCtx, setUploadedFileCtx] = useState<{
    fileName: string;
    extractedText: string;
    charCount: number;
  } | null>(null);
  const [extractingFile, setExtractingFile] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [examLocked, setExamLocked] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [hydratedStorageKey, setHydratedStorageKey] = useState<string>("");
  const hydratedParamsRef = useRef(false);

  const storageKey = useMemo(() => {
    const scope = selectedNoteId
      ? `note_${selectedNoteId}`
      : uploadedFileCtx?.fileName
      ? `file_${uploadedFileCtx.fileName}`
      : "general";
    return userId ? `studentspark_aitutor_${userId}_${scope}` : "";
  }, [userId, selectedNoteId, uploadedFileCtx?.fileName]);

  useEffect(() => {
    if (!storageKey) {
      setHydratedStorageKey("");
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setMessages(Array.isArray(parsed) ? parsed : []);
      } else {
        setMessages([]);
      }
    } catch {
      setMessages([]);
    } finally {
      setHydratedStorageKey(storageKey);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || hydratedStorageKey !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-50)));
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, hydratedStorageKey, messages]);

  useEffect(() => {
    if (!userId || !hydratedParamsRef.current) return;
    try {
      const key = `studentspark_aitutor_last_note_${userId}`;
      if (selectedNoteId) {
        localStorage.setItem(key, selectedNoteId);
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userId, selectedNoteId]);

  useEffect(() => {
    if (!userId) return;
    try {
      const key = `studentspark_aitutor_file_${userId}`;
      if (uploadedFileCtx) {
        sessionStorage.setItem(key, JSON.stringify(uploadedFileCtx));
      } else {
        sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userId, uploadedFileCtx]);

  useEffect(() => {
    const checkLock = () => {
      try {
        setExamLocked(localStorage.getItem(EXAM_LOCK_STORAGE_KEY) === "1");
      } catch {
        setExamLocked(false);
      }
    };
    checkLock();
    window.addEventListener("storage", checkLock);
    const id = setInterval(checkLock, 2000);
    return () => {
      window.removeEventListener("storage", checkLock);
      clearInterval(id);
    };
  }, []);

  const { data: notes = [] } = useQuery({
    queryKey: ["web", "notes", userId],
    queryFn: () => studentNotesApi.list(userId),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (hydratedParamsRef.current || !userId) return;
    hydratedParamsRef.current = true;
    const paramNote = searchParams.get("noteId");
    const paramTopic = searchParams.get("topic");
    const paramMode = searchParams.get("mode") as TutorMode | null;
    if (paramNote) {
      setSelectedNoteId(paramNote);
    } else {
      try {
        const savedNote = localStorage.getItem(`studentspark_aitutor_last_note_${userId}`);
        if (savedNote) setSelectedNoteId(savedNote);
      } catch {
        // Ignore storage errors
      }
    }
    try {
      const savedFile = sessionStorage.getItem(`studentspark_aitutor_file_${userId}`);
      if (savedFile) {
        const parsed = JSON.parse(savedFile);
        if (parsed?.fileName && parsed?.extractedText) {
          setUploadedFileCtx(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
    if (paramMode && MODES.some((m) => m.id === paramMode)) setMode(paramMode);
    if (paramTopic) {
      setCustomContext((prev) => prev || `Topic focus: ${paramTopic}`);
      setInput(`Teach me "${paramTopic}" clearly with examples and exam tips.`);
    }
  }, [searchParams, userId]);

  const handleFileUploadForTutor = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error("File too large. Maximum size is 15 MB.");
      return;
    }
    setExtractingFile(true);
    try {
      const res = await studentNotesApi.extractTutorFile(file);
      setUploadedFileCtx({
        fileName: res.fileName || file.name,
        extractedText: res.extractedText,
        charCount: res.charCount,
      });
      toast.success(`Loaded "${res.fileName || file.name}" into AI Tutor context!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setExtractingFile(false);
    }
  };

  const handleSend = async (questionOverride?: string) => {
    if (examLocked) {
      toast.error("AI Tutor is disabled while an exam/proctored assessment is active.");
      return;
    }
    const q = (questionOverride ?? input).trim();
    if (!q) return;
    if (!questionOverride) setInput("");

    const nextMsgs = [...messages, { role: "user" as const, content: q }];
    setMessages(nextMsgs);
    setLoading(true);

    const combinedContext = [
      uploadedFileCtx
        ? `[Uploaded Study Document: ${uploadedFileCtx.fileName}]\n${uploadedFileCtx.extractedText}`
        : "",
      customContext.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");

    try {
      const res = await studentNotesApi.askAiTutor({
        question: q,
        mode,
        noteId: selectedNoteId || undefined,
        contextText: combinedContext || undefined,
        chatHistory: nextMsgs.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });
      setMessages([
        ...nextMsgs,
        {
          role: "assistant",
          content: res.answer,
          followUps: res.suggestedFollowUps || [],
        },
      ]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setLoading(false);
    }
  };

  if (examLocked) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/40 bg-rose-500/10 p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-lg font-extrabold text-rose-600 dark:text-rose-300">
          AI Tutor Locked During Proctored Exam
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Finish and submit your active Timed Exam, Mock CBT, or Tournament attempt before using the AI Study Tutor.
        </p>
      </div>
    );
  }

  const lastAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.content;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="h-6 w-6 text-indigo-500" />
            Personal AI Study Tutor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ask anything, attach your lecture notes, or switch between Simple, Deep Dive, Quiz Me &amp; Exam Tips modes.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-500 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Chat
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                if (!loading && (messages.length === 0 || selectedNoteId || uploadedFileCtx || customContext.trim())) {
                  void handleSend(m.autoPrompt);
                }
              }}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                mode === m.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
              title={m.hint}
            >
              {m.label}
            </button>
          ))}
        </div>
        {badgeTextFor("ask_note") && (
          <PremiumLimitBadge text={badgeTextFor("ask_note")!} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Context Selector */}
        <div className="lg:col-span-4 space-y-4 text-xs">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="font-bold flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-indigo-500" />
              Study Context (Optional)
            </label>
            <select
              value={selectedNoteId}
              onChange={(e) => setSelectedNoteId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">General Subject / All Topics</option>
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  Note: {n.title}
                </option>
              ))}
            </select>

            <div>
              <label className="mb-1.5 block font-semibold text-slate-500">
                Upload PDF, Image or Text File
              </label>
              {uploadedFileCtx ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-500/10 p-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900 dark:text-white">
                        {uploadedFileCtx.fileName}
                      </p>
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-300">
                        {uploadedFileCtx.charCount.toLocaleString()} chars extracted
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadedFileCtx(null)}
                    className="rounded-lg p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    aria-label="Remove uploaded file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 px-3 py-3 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors">
                  <Upload className="h-4 w-4" />
                  <span>
                    {extractingFile
                      ? "Reading document..."
                      : "Upload PDF / Photo / TXT (max 15 MB)"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,application/pdf,image/*,text/plain"
                    disabled={extractingFile}
                    onChange={handleFileUploadForTutor}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-500">
                Or paste a tough paragraph / question
              </label>
              <textarea
                rows={4}
                value={customContext}
                onChange={(e) => setCustomContext(e.target.value)}
                placeholder="Paste theorem, equation, or passage..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
              />
            </div>
          </div>

          {lastAssistantMsg && (
            <StudyAudioPlayer
              text={lastAssistantMsg}
              title="Listen to Latest Explanation"
            />
          )}
        </div>

        {/* Right Chat Area */}
        <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col min-h-[460px] max-h-[650px]">
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center space-y-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-bold">Ask your AI Tutor anything</p>
                  <p className="mt-1 text-xs text-slate-500 max-w-sm">
                    Try a starter prompt below or type any concept, equation, or past question.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                  {(uploadedFileCtx
                    ? [
                        `Summarize the key ideas in "${uploadedFileCtx.fileName}"`,
                        "Quiz me with 5 questions from my uploaded file",
                        "Explain the hardest concepts in this file simply",
                      ]
                    : [
                        "Explain photosynthesis simply with a memory trick",
                        "Quiz me with 3 JAMB Physics questions",
                        "What are common pitfalls in organic chemistry IUPAC naming?",
                      ]
                  ).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-indigo-600 text-white whitespace-pre-wrap"
                        : "border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    {msg.role === "assistant" ? (
                      <SimpleMarkdown content={msg.content} />
                    ) : (
                      msg.content
                    )}
                  </div>
                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.followUps.map((f, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => void handleSend(f)}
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
            {loading && (
              <p className="text-xs font-semibold text-indigo-500">
                AI Tutor is preparing your answer...
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="mt-3 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3"
          >
            <label
              className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Upload PDF, photo, or text file for AI Tutor"
            >
              <Paperclip className="h-4 w-4" />
              <input
                type="file"
                accept=".pdf,.txt,.md,.csv,application/pdf,image/*,text/plain"
                disabled={extractingFile}
                onChange={handleFileUploadForTutor}
                className="hidden"
              />
            </label>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                uploadedFileCtx
                  ? `Ask anything about "${uploadedFileCtx.fileName}"...`
                  : "Ask your AI Tutor..."
              }
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function AiTutorPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading AI Tutor...</div>}>
      <AiTutorContent />
    </Suspense>
  );
}
