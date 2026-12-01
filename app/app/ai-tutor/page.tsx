"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { toast } from "sonner";
import {
  BookOpen,
  Bot,
  Clock,
  Eye,
  FileText,
  History,
  MessageSquare,
  Paperclip,
  Plus,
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

type UploadedFileCtx = {
  fileName: string;
  extractedText: string;
  charCount: number;
};

type TutorSession = {
  id: string;
  title: string;
  mode: TutorMode;
  noteId?: string;
  noteTitle?: string;
  uploadedFile?: UploadedFileCtx | null;
  customContext?: string;
  messages: ChatMsg[];
  createdAt: string;
  updatedAt: string;
};

const sessionsKeyFor = (uid: string) => `studentspark_aitutor_sessions_${uid}`;
const activeIdKeyFor = (uid: string) => `studentspark_aitutor_active_${uid}`;

function createSessionId(): string {
  return `ts_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
      " · " +
      d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function sortSessions(list: TutorSession[]): TutorSession[] {
  return [...list].sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime(),
  );
}

function mergeSessionLists(a: TutorSession[], b: TutorSession[]): TutorSession[] {
  const byId = new Map<string, TutorSession>();
  for (const item of [...a, ...b]) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      continue;
    }
    const prevMsgs = Array.isArray(prev.messages) ? prev.messages.length : 0;
    const nextMsgs = Array.isArray(item.messages) ? item.messages.length : 0;
    const prevTime = new Date(prev.updatedAt || 0).getTime();
    const nextTime = new Date(item.updatedAt || 0).getTime();
    const winner =
      nextMsgs > prevMsgs || (nextMsgs === prevMsgs && nextTime >= prevTime)
        ? item
        : prev;
    const fullFile =
      (item.uploadedFile?.extractedText?.length || 0) >=
      (prev.uploadedFile?.extractedText?.length || 0)
        ? item.uploadedFile
        : prev.uploadedFile;
    byId.set(item.id, {
      ...winner,
      uploadedFile: fullFile ?? winner.uploadedFile ?? null,
    });
  }
  return sortSessions(Array.from(byId.values())).slice(0, 40);
}

function writeSessionsSync(
  uid: string,
  list: TutorSession[],
  nextActiveId?: string | null,
) {
  if (!uid) return;
  const trimmed = sortSessions(list)
    .slice(0, 40)
    .map((s) => ({ ...s, messages: (s.messages || []).slice(-60) }));
  void idbSet(sessionsKeyFor(uid), trimmed).catch(() => undefined);
  try {
    localStorage.setItem(sessionsKeyFor(uid), JSON.stringify(trimmed));
  } catch {
    try {
      const compact = trimmed.map((s) => ({
        ...s,
        uploadedFile: s.uploadedFile
          ? {
              ...s.uploadedFile,
              extractedText: s.uploadedFile.extractedText.slice(0, 4000),
            }
          : null,
      }));
      localStorage.setItem(sessionsKeyFor(uid), JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }
  if (nextActiveId !== undefined) {
    try {
      if (nextActiveId) {
        localStorage.setItem(activeIdKeyFor(uid), nextActiveId);
      } else {
        localStorage.removeItem(activeIdKeyFor(uid));
      }
    } catch {
      // Ignore storage errors
    }
  }
}

function AiTutorContent() {
  const user = useWebAuthStore((s) => s.user);
  const userId = user?.id || "";
  const searchParams = useSearchParams();
  const { badgeTextFor } = usePremiumStudyAccess();

  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const sessionsRef = useRef<TutorSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [mode, setMode] = useState<TutorMode>("GENERAL");
  const [selectedNoteId, setSelectedNoteId] = useState<string>("");
  const [customContext, setCustomContext] = useState("");
  const [uploadedFileCtx, setUploadedFileCtx] = useState<UploadedFileCtx | null>(null);
  const [showSourcePreview, setShowSourcePreview] = useState(false);
  const [extractingFile, setExtractingFile] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [examLocked, setExamLocked] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const hydratedUserRef = useRef<string>("");

  const persistSessions = useCallback(
    (nextList: TutorSession[], nextActiveId?: string | null) => {
      const sorted = sortSessions(nextList).slice(0, 40);
      sessionsRef.current = sorted;
      setSessions(sorted);
      writeSessionsSync(userId, sorted, nextActiveId);
    },
    [userId],
  );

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
    if (!userId || hydratedUserRef.current === userId) return;
    hydratedUserRef.current = userId;
    let cancelled = false;

    const loadAll = async () => {
      let lsList: TutorSession[] = [];
      let idbList: TutorSession[] = [];
      try {
        const raw = localStorage.getItem(sessionsKeyFor(userId));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) lsList = parsed;
        }
      } catch {
        // Ignore parse error
      }
      try {
        const stored = await idbGet<TutorSession[]>(sessionsKeyFor(userId));
        if (Array.isArray(stored)) idbList = stored;
      } catch {
        // Ignore IDB error
      }

      // Recover any legacy single-key chats into TutorSession records
      const migrated: TutorSession[] = [];
      try {
        const prefix = `studentspark_aitutor_${userId}_`;
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(prefix)) continue;
          const suffix = k.slice(prefix.length);
          if (
            suffix === `sessions_${userId}` ||
            suffix.startsWith("sessions_") ||
            suffix.startsWith("active_") ||
            suffix.startsWith("last_note_")
          ) {
            continue;
          }
          const rawLegacy = localStorage.getItem(k);
          if (!rawLegacy) continue;
          const parsedLegacy = JSON.parse(rawLegacy);
          if (!Array.isArray(parsedLegacy) || parsedLegacy.length === 0) continue;
          const noteId = suffix.startsWith("note_") ? suffix.slice(5) : undefined;
          const fileName = suffix.startsWith("file_") ? suffix.slice(5) : undefined;
          const firstQ =
            parsedLegacy.find((m: any) => m?.role === "user")?.content || "Saved Study Chat";
          const nowIso = new Date().toISOString();
          migrated.push({
            id: `legacy_${suffix}`,
            title: fileName || firstQ.slice(0, 56),
            mode: "GENERAL",
            ...(noteId ? { noteId } : {}),
            ...(fileName
              ? {
                  uploadedFile: {
                    fileName,
                    extractedText: "",
                    charCount: 0,
                  },
                }
              : {}),
            messages: parsedLegacy,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      } catch {
        // Ignore legacy migration errors
      }

      if (cancelled) return;
      const merged = mergeSessionLists(mergeSessionLists(idbList, lsList), migrated);
      if (migrated.length > 0 && merged.length > 0) {
        writeSessionsSync(userId, merged);
      }
      sessionsRef.current = merged;
      setSessions(merged);

      const paramNote = searchParams.get("noteId");
      const paramTopic = searchParams.get("topic");
      const paramMode = searchParams.get("mode") as TutorMode | null;

      if (paramMode && MODES.some((m) => m.id === paramMode)) {
        setMode(paramMode);
      }

      if (paramTopic) {
        setActiveSessionId(null);
        setSelectedNoteId(paramNote || "");
        setUploadedFileCtx(null);
        setCustomContext(`Topic focus: ${paramTopic}`);
        setMessages([]);
        setInput(`Teach me "${paramTopic}" clearly with examples and exam tips.`);
        setSessionsLoaded(true);
        return;
      }

      if (paramNote) {
        const match = merged.find((s) => s.noteId === paramNote);
        if (match) {
          setActiveSessionId(match.id);
          setMode(match.mode || "GENERAL");
          setSelectedNoteId(match.noteId || paramNote);
          setUploadedFileCtx(match.uploadedFile || null);
          setCustomContext(match.customContext || "");
          setMessages(match.messages || []);
        } else {
          setActiveSessionId(null);
          setSelectedNoteId(paramNote);
          setUploadedFileCtx(null);
          setCustomContext("");
          setMessages([]);
        }
        setSessionsLoaded(true);
        return;
      }

      let savedActiveId: string | null = null;
      try {
        savedActiveId = localStorage.getItem(activeIdKeyFor(userId));
      } catch {
        // Ignore storage error
      }
      const chosen =
        (savedActiveId ? merged.find((s) => s.id === savedActiveId) : null) ||
        merged[0] ||
        null;
      if (chosen) {
        setActiveSessionId(chosen.id);
        setMode(chosen.mode || "GENERAL");
        setSelectedNoteId(chosen.noteId || "");
        setUploadedFileCtx(chosen.uploadedFile || null);
        setCustomContext(chosen.customContext || "");
        setMessages(chosen.messages || []);
      }
      setSessionsLoaded(true);
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [userId, searchParams]);

  // Fill in noteTitle for migrated/legacy sessions once notes load
  useEffect(() => {
    if (!userId || notes.length === 0 || sessionsRef.current.length === 0) return;
    let changed = false;
    const next = sessionsRef.current.map((s) => {
      if (s.noteId && !s.noteTitle) {
        const found = notes.find((n) => n.id === s.noteId);
        if (found?.title) {
          changed = true;
          return {
            ...s,
            noteTitle: found.title,
            title:
              s.title === "Saved Study Chat" || !s.title ? found.title : s.title,
          };
        }
      }
      return s;
    });
    if (changed) persistSessions(next);
  }, [notes, userId, persistSessions]);

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setSelectedNoteId("");
    setUploadedFileCtx(null);
    setCustomContext("");
    setShowSourcePreview(false);
    try {
      if (userId) localStorage.removeItem(activeIdKeyFor(userId));
    } catch {
      // Ignore storage error
    }
  };

  const selectSession = (session: TutorSession) => {
    setActiveSessionId(session.id);
    setMode(session.mode || "GENERAL");
    setSelectedNoteId(session.noteId || "");
    setUploadedFileCtx(session.uploadedFile || null);
    setCustomContext(session.customContext || "");
    setMessages(session.messages || []);
    setShowSourcePreview(false);
    try {
      if (userId) localStorage.setItem(activeIdKeyFor(userId), session.id);
    } catch {
      // Ignore storage error
    }
  };

  const deleteSession = (sessionId: string) => {
    const remaining = sessionsRef.current.filter((s) => s.id !== sessionId);
    if (activeSessionId === sessionId) {
      const nextActive = remaining[0] || null;
      persistSessions(remaining, nextActive?.id ?? null);
      if (nextActive) {
        setActiveSessionId(nextActive.id);
        setMode(nextActive.mode || "GENERAL");
        setSelectedNoteId(nextActive.noteId || "");
        setUploadedFileCtx(nextActive.uploadedFile || null);
        setCustomContext(nextActive.customContext || "");
        setMessages(nextActive.messages || []);
      } else {
        setActiveSessionId(null);
        setMessages([]);
        setUploadedFileCtx(null);
        setSelectedNoteId("");
        setCustomContext("");
      }
      setShowSourcePreview(false);
    } else {
      persistSessions(remaining);
    }
  };

  const handleSelectNote = (nextNoteId: string) => {
    if (!nextNoteId) {
      setSelectedNoteId("");
      return;
    }
    const existingForNote = sessionsRef.current.find((s) => s.noteId === nextNoteId);
    if (existingForNote) {
      selectSession(existingForNote);
      return;
    }
    if (messages.length > 0 || uploadedFileCtx) {
      setActiveSessionId(null);
      setMessages([]);
      setUploadedFileCtx(null);
      setCustomContext("");
      setShowSourcePreview(false);
    }
    setSelectedNoteId(nextNoteId);
  };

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
      const nextFile: UploadedFileCtx = {
        fileName: res.fileName || file.name,
        extractedText: res.extractedText,
        charCount: res.charCount,
      };
      const nowIso = new Date().toISOString();
      const shouldStartFresh = Boolean(
        messages.length > 0 ||
          selectedNoteId ||
          (uploadedFileCtx && uploadedFileCtx.fileName !== nextFile.fileName),
      );
      if (!shouldStartFresh && activeSessionId) {
        const updated = sessionsRef.current.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                title: nextFile.fileName,
                uploadedFile: nextFile,
                updatedAt: nowIso,
              }
            : s,
        );
        setUploadedFileCtx(nextFile);
        persistSessions(updated, activeSessionId);
      } else {
        const newSession: TutorSession = {
          id: createSessionId(),
          title: nextFile.fileName,
          mode,
          uploadedFile: nextFile,
          customContext: "",
          messages: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setActiveSessionId(newSession.id);
        setSelectedNoteId("");
        setCustomContext("");
        setMessages([]);
        setUploadedFileCtx(nextFile);
        setShowSourcePreview(false);
        persistSessions([newSession, ...sessionsRef.current], newSession.id);
      }
      toast.success(`Loaded "${nextFile.fileName}" into AI Tutor context!`);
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

    const nextMsgs: ChatMsg[] = [...messages, { role: "user", content: q }];
    setMessages(nextMsgs);
    setLoading(true);

    const nowIso = new Date().toISOString();
    const linkedNote = notes.find((n) => n.id === selectedNoteId);
    const targetSessionId = activeSessionId || createSessionId();
    const existingTarget = sessionsRef.current.find((s) => s.id === targetSessionId);
    const derivedTitle =
      uploadedFileCtx?.fileName ||
      linkedNote?.title ||
      existingTarget?.title ||
      q.slice(0, 56);

    const updatedSessionBeforeApi: TutorSession = {
      id: targetSessionId,
      title: derivedTitle,
      mode,
      ...(selectedNoteId ? { noteId: selectedNoteId } : {}),
      ...(linkedNote?.title || existingTarget?.noteTitle
        ? { noteTitle: linkedNote?.title || existingTarget?.noteTitle }
        : {}),
      uploadedFile: uploadedFileCtx ?? existingTarget?.uploadedFile ?? null,
      customContext: customContext.trim() || undefined,
      messages: nextMsgs,
      createdAt: existingTarget?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setActiveSessionId(targetSessionId);
    persistSessions(
      [
        updatedSessionBeforeApi,
        ...sessionsRef.current.filter((s) => s.id !== targetSessionId),
      ],
      targetSessionId,
    );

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
      const finalMsgs: ChatMsg[] = [
        ...nextMsgs,
        {
          role: "assistant",
          content: res.answer,
          followUps: res.suggestedFollowUps || [],
        },
      ];
      setMessages(finalMsgs);
      const finishedAt = new Date().toISOString();
      const currentTarget =
        sessionsRef.current.find((s) => s.id === targetSessionId) ||
        updatedSessionBeforeApi;
      persistSessions(
        [
          { ...currentTarget, messages: finalMsgs, mode, updatedAt: finishedAt },
          ...sessionsRef.current.filter((s) => s.id !== targetSessionId),
        ],
        targetSessionId,
      );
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                if (activeSessionId) {
                  persistSessions(
                    sessionsRef.current.map((s) =>
                      s.id === activeSessionId
                        ? { ...s, messages: [], updatedAt: new Date().toISOString() }
                        : s,
                    ),
                    activeSessionId,
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Messages
            </button>
          )}
        </div>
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
        {/* Left Context & Past Chats Sidebar */}
        <div className="lg:col-span-4 space-y-4 text-xs">
          {/* Past Chats & Notes History */}
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
                <History className="h-4 w-4 text-indigo-500" />
                Past Chats ({sessions.length})
              </p>
              <button
                type="button"
                onClick={startNewChat}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                New
              </button>
            </div>

            {!sessionsLoaded ? (
              <p className="py-4 text-center text-[11px] text-slate-400">
                Loading past chats...
              </p>
            ) : sessions.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-slate-400">
                Your uploaded note chats and AI conversations will appear here automatically.
              </p>
            ) : (
              <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                {sessions.map((s) => {
                  const isActive = activeSessionId === s.id;
                  const resolvedNoteTitle =
                    s.noteTitle ||
                    (s.noteId ? notes.find((n) => n.id === s.noteId)?.title : undefined);
                  const lastMsg = s.messages?.[s.messages.length - 1]?.content;
                  return (
                    <div
                      key={s.id}
                      className={`group flex items-start justify-between gap-2 rounded-2xl border p-2.5 transition-colors ${
                        isActive
                          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                          : "border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectSession(s)}
                        className="min-w-0 flex-1 text-left cursor-pointer space-y-1"
                      >
                        <p className="truncate font-bold text-slate-900 dark:text-white">
                          {s.title || "AI Tutor Session"}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {s.uploadedFile ? (
                            <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <FileText className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{s.uploadedFile.fileName}</span>
                            </span>
                          ) : resolvedNoteTitle ? (
                            <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <BookOpen className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{resolvedNoteTitle}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              <Sparkles className="h-2.5 w-2.5 shrink-0" />
                              General
                            </span>
                          )}
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-400">
                            <MessageSquare className="h-2.5 w-2.5" />
                            {s.messages?.length || 0}
                          </span>
                        </div>
                        {lastMsg && (
                          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {lastMsg}
                          </p>
                        )}
                        <p className="flex items-center gap-1 text-[10px] text-slate-400">
                          <Clock className="h-2.5 w-2.5" />
                          {formatShortTime(s.updatedAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSession(s.id);
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                        title="Delete chat"
                        aria-label="Delete chat"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="font-bold flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-indigo-500" />
              Study Context (Optional)
            </label>
            <select
              value={selectedNoteId}
              onChange={(e) => handleSelectNote(e.target.value)}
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
                        {uploadedFileCtx.charCount > 0
                          ? `${uploadedFileCtx.charCount.toLocaleString()} chars extracted`
                          : "Attached study file"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedFileCtx(null);
                      setShowSourcePreview(false);
                    }}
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
        <div className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col min-h-[500px] max-h-[700px]">
          {/* Active Note / File Source Banner */}
          {(() => {
            const activeNoteObj = selectedNoteId
              ? notes.find((n) => n.id === selectedNoteId)
              : null;
            const activeSessionObj = activeSessionId
              ? sessions.find((s) => s.id === activeSessionId)
              : null;
            if (!uploadedFileCtx && !activeNoteObj && !activeSessionObj?.noteTitle) {
              return null;
            }
            return (
              <div className="mb-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/25 px-3.5 py-2.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {uploadedFileCtx ? (
                      <FileText className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    ) : (
                      <BookOpen className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span className="truncate font-bold text-slate-800 dark:text-slate-100">
                      {uploadedFileCtx
                        ? `Chat based on uploaded note: ${uploadedFileCtx.fileName}`
                        : `Chat based on Studio Note: ${activeNoteObj?.title || activeSessionObj?.noteTitle}`}
                    </span>
                  </div>
                  {uploadedFileCtx?.extractedText ? (
                    <button
                      type="button"
                      onClick={() => setShowSourcePreview((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      {showSourcePreview ? "Hide Note Text" : "Preview Note"}
                    </button>
                  ) : selectedNoteId ? (
                    <Link
                      href="/app/academics"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <BookOpen className="h-3 w-3" />
                      Open in Studio
                    </Link>
                  ) : null}
                </div>
                {showSourcePreview && uploadedFileCtx?.extractedText && (
                  <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 font-sans text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                    {uploadedFileCtx.extractedText}
                  </pre>
                )}
              </div>
            );
          })()}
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
