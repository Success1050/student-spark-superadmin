"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  Landmark,
  Layers,
  ListChecks,
  Paperclip,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { promptDialog } from "@/lib/utils/confirm";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { STATIC_STALE_MS } from "@/lib/constants/query";

interface SchemeWeek {
  weekNumber: number;
  weekLabel?: string;
  topic: string;
  subtopics?: string[];
  objectives?: string[];
  noteId?: string | null;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || "");
      resolve(s.includes(",") ? s.split(",")[1] : s);
    };
    r.onerror = () => reject(new Error("Could not read file"));
    r.readAsDataURL(file);
  });
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printBoardCopy(title: string, meta: string, body: string, topics: string[] = []) {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    toast.error("Allow popups to print board copy.");
    return;
  }
  const topicsHtml = topics.length
    ? `<p style="margin:10px 0;font-size:13px;"><strong>Key Topics:</strong> ${topics
        .map((t) => `<span style="background:#eef2ff;padding:3px 8px;border-radius:6px;margin-right:6px;">#${escapeHtml(t)}</span>`)
        .join(" ")}</p>`
    : "";
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; line-height: 1.65; }
          .head { border-bottom: 3px solid #4f46e5; padding-bottom: 12px; margin-bottom: 18px; }
          h1 { margin: 6px 0; font-size: 22px; }
          .meta { color: #475569; font-size: 13px; font-weight: 600; }
          .content { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; white-space: pre-wrap; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="head">
          <div class="meta">${escapeHtml(meta)}</div>
          <h1>${escapeHtml(title)}</h1>
          ${topicsHtml}
        </div>
        <div class="content">${escapeHtml(body)}</div>
      </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export default function TeacherNotesAndSchemePage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [tab, setTab] = useState<"NOTES" | "SCHEME" | "ROYALTIES">("NOTES");
  const [filterSubjectId, setFilterSubjectId] = useState<string>("ALL");
  // "ALL" or "term:<id>" / "session:<id>" (filters by the date the note was shared)
  const [filterTermKey, setFilterTermKey] = useState<string>("ALL");

  // Create / Edit Lesson Note Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [topicsCsv, setTopicsCsv] = useState("");
  const [content, setContent] = useState("");
  const [genMode, setGenMode] = useState<"FULL_NOTE" | "SUMMARIZE">("FULL_NOTE");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [activeSchemeWeekTarget, setActiveSchemeWeekTarget] = useState<{
    schemeId: string;
    weekNumber: number;
  } | null>(null);

  // Preview Note Modal
  const [previewNote, setPreviewNote] = useState<any | null>(null);

  // Scheme of Work Studio state
  const [schemeSubjectId, setSchemeSubjectId] = useState("");
  const [termLabel, setTermLabel] = useState(isTertiary ? "First Semester" : "First Term");
  const [schemeRawText, setSchemeRawText] = useState("");
  const [schemeFile, setSchemeFile] = useState<File | null>(null);
  const [parsingScheme, setParsingScheme] = useState(false);
  const [savingScheme, setSavingScheme] = useState(false);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string | null>(null);
  const [draftScheme, setDraftScheme] = useState<{
    id?: string;
    subjectId: string;
    termLabel: string;
    title: string;
    rawText?: string;
    weeks: SchemeWeek[];
  } | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    running: boolean;
    done: number;
    total: number;
    label: string;
  } | null>(null);

  // Royalties
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  const {
    data: rawCourses,
    isLoading: coursesLoading,
    isError: coursesError,
    refetch: refetchCourses,
  } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
  });

  const { data: rawClasses = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
  });

  const courses = useMemo(() => {
    const direct = Array.isArray(rawCourses)
      ? rawCourses
      : Array.isArray((rawCourses as any)?.data)
        ? (rawCourses as any).data
        : [];
    if (direct.length > 0) return direct;
    const classList = Array.isArray(rawClasses)
      ? rawClasses
      : Array.isArray((rawClasses as any)?.data)
        ? (rawClasses as any).data
        : [];
    return classList.flatMap((cls: any) =>
      (cls.assignedSubjects || []).map((sub: any) => ({
        id: sub.id,
        name: sub.name,
        courseCode: sub.courseCode,
        classId: cls.id,
        className: cls.name,
      })),
    );
  }, [rawCourses, rawClasses]);

  const { data: termsRes } = useQuery({
    queryKey: ["web", "teacher", "terms", user?.schoolId],
    queryFn: () => schoolAdminPortalApi.terms(String(user?.schoolId)),
    enabled: Boolean(user?.schoolId),
    staleTime: STATIC_STALE_MS,
  });
  const termSessions: any[] = termsRes?.sessions || [];

  // Unfiltered by term: the Scheme tab links weeks to these notes, so it must see every note.
  const { data: notes = [], refetch: refetchAllNotes } = useQuery({
    queryKey: ["web", "teacher", "notes", filterSubjectId],
    queryFn: () =>
      teacherPortalApi.notes(filterSubjectId === "ALL" ? undefined : filterSubjectId),
  });
  // Term-filtered list, only for the Notes tab.
  const { data: notesRes, refetch: refetchTermNotes } = useQuery({
    queryKey: ["web", "teacher", "notes", filterSubjectId, filterTermKey],
    queryFn: () =>
      teacherPortalApi.notesWithMeta({
        subjectId: filterSubjectId === "ALL" ? undefined : filterSubjectId,
        termId: filterTermKey.startsWith("term:") ? filterTermKey.slice(5) : undefined,
        sessionId: filterTermKey.startsWith("session:") ? filterTermKey.slice(8) : undefined,
      }),
    enabled: filterTermKey !== "ALL",
  });
  const shownNotes: any[] = filterTermKey === "ALL" ? notes : notesRes?.notes || [];
  const refetchNotes = async () => {
    await Promise.all([refetchAllNotes(), filterTermKey !== "ALL" ? refetchTermNotes() : Promise.resolve()]);
  };

  const { data: schemes = [], refetch: refetchSchemes } = useQuery({
    queryKey: ["web", "teacher", "schemes"],
    queryFn: () => teacherPortalApi.listSchemes(),
    enabled: tab === "SCHEME" || Boolean(activeSchemeWeekTarget),
  });

  const { data: royalties, refetch: refetchRoyalties } = useQuery({
    queryKey: ["web", "teacher", "royalties"],
    queryFn: () => teacherPortalApi.royalties(),
    enabled: tab === "ROYALTIES" && isTertiary,
  });

  const { data: banks = [] } = useQuery({
    queryKey: ["web", "finance", "banks"],
    queryFn: () => teacherPortalApi.banks(),
    staleTime: STATIC_STALE_MS,
    enabled: tab === "ROYALTIES" && isTertiary,
  });

  const activeSubjectId = subjectId || courses[0]?.id || "";
  const activeSchemeSubjectId = schemeSubjectId || courses[0]?.id || "";

  useEffect(() => {
    if (!draftScheme && schemes.length > 0 && selectedSchemeId === null) {
      setSelectedSchemeId(schemes[0].id);
    }
  }, [schemes, draftScheme, selectedSchemeId]);

  const currentScheme = useMemo(() => {
    if (draftScheme) return draftScheme;
    return schemes.find((s: any) => s.id === selectedSchemeId) || schemes[0] || null;
  }, [draftScheme, schemes, selectedSchemeId]);

  const noteById = useMemo(() => {
    const map = new Map<string, any>();
    for (const n of notes) map.set(n.id, n);
    return map;
  }, [notes]);

  const openCreateModalForTopic = (opts?: {
    subId?: string;
    initialTopic?: string;
    initialTopics?: string[];
    schemeLink?: { schemeId: string; weekNumber: number };
  }) => {
    setEditingNoteId(null);
    setSubjectId(opts?.subId || activeSubjectId);
    setTopic(opts?.initialTopic || "");
    setTitle("");
    setTopicsCsv((opts?.initialTopics || []).join(", "));
    setContent("");
    setAttachedFile(null);
    setActiveSchemeWeekTarget(opts?.schemeLink || null);
    setCreateOpen(true);
  };

  const openEditNoteModal = (n: any) => {
    setPreviewNote(null);
    setEditingNoteId(n.id);
    setSubjectId(n.subjectId || activeSubjectId);
    setTitle(n.title || "");
    setTopic("");
    setTopicsCsv(Array.isArray(n.listsOfTopic) ? n.listsOfTopic.join(", ") : "");
    setContent(n.summary || n.content || "");
    setAttachedFile(null);
    setActiveSchemeWeekTarget(null);
    setCreateOpen(true);
  };

  const handleSaveNote = async () => {
    const chosenCourse = courses.find((c: any) => c.id === activeSubjectId) || courses[0];
    if (!chosenCourse && !editingNoteId) {
      toast.error("Select a subject/class first.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a lesson note title.");
      return;
    }
    if (!content.trim() && !attachedFile && !editingNoteId) {
      toast.error("Write or AI-draft the note content, or attach a handout file.");
      return;
    }

    setSavingNote(true);
    try {
      const listsOfTopic = topicsCsv
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);

      if (editingNoteId) {
        await teacherPortalApi.updateNote(editingNoteId, {
          title: title.trim(),
          summary: content.trim(),
          listsOfTopic,
          alsoPostToClassHandouts: true,
        });
        toast.success("Lesson note updated!");
      } else {
        let fileBase64: string | undefined;
        if (attachedFile) {
          fileBase64 = await readFileAsBase64(attachedFile);
        }
        const created = await teacherPortalApi.createNote({
          title: title.trim(),
          summary: content.trim() || undefined,
          courseCode: chosenCourse.courseCode || "NOTE",
          subjectId: chosenCourse.id,
          classId: chosenCourse.classId,
          listsOfTopic,
          fileBase64,
          fileName: attachedFile?.name,
          mimeType: attachedFile?.type,
          fileSize: attachedFile?.size,
          alsoPostToClassHandouts: true,
        });

        // If created from a Scheme of Work week, link & persist noteId back onto the scheme
        if (activeSchemeWeekTarget && currentScheme?.id === activeSchemeWeekTarget.schemeId) {
          const updatedWeeks = (currentScheme.weeks || []).map((w: SchemeWeek) =>
            w.weekNumber === activeSchemeWeekTarget.weekNumber
              ? { ...w, noteId: created?.id || null }
              : w,
          );
          await teacherPortalApi.saveScheme({
            id: currentScheme.id,
            subjectId: currentScheme.subjectId,
            termLabel: currentScheme.termLabel,
            title: currentScheme.title,
            weeks: updatedWeeks,
          });
          void refetchSchemes();
        }
        toast.success("Lesson note published to class & E-Library!");
      }

      setCreateOpen(false);
      setEditingNoteId(null);
      setActiveSchemeWeekTarget(null);
      await refetchNotes();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingNote(false);
    }
  };

  const handleParseScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSchemeSubjectId) {
      toast.error("Please choose a subject/class first.");
      return;
    }
    if (!schemeRawText.trim() && !schemeFile) {
      toast.error("Upload a photo/PDF of your paper Scheme of Work or paste the weeks text.");
      return;
    }

    setParsingScheme(true);
    try {
      let fileBase64: string | undefined;
      if (schemeFile) {
        fileBase64 = await readFileAsBase64(schemeFile);
      }
      const parsed = await teacherPortalApi.parseScheme({
        subjectId: activeSchemeSubjectId,
        termLabel,
        rawText: schemeRawText.trim() || undefined,
        fileBase64,
        fileName: schemeFile?.name,
        mimeType: schemeFile?.type,
      });

      const saved = await teacherPortalApi.saveScheme({
        subjectId: parsed.subjectId,
        termLabel: parsed.termLabel,
        title: parsed.title,
        rawText: parsed.rawText,
        weeks: parsed.weeks,
      });

      setDraftScheme(null);
      setSelectedSchemeId(saved.id);
      setSchemeRawText("");
      setSchemeFile(null);
      await refetchSchemes();
      toast.success(`Parsed & saved ${saved.weeks?.length || 0} scheme weeks!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setParsingScheme(false);
    }
  };

  const handleSaveCurrentScheme = async (schemeToSave: any) => {
    setSavingScheme(true);
    try {
      const saved = await teacherPortalApi.saveScheme({
        id: schemeToSave.id,
        subjectId: schemeToSave.subjectId,
        termLabel: schemeToSave.termLabel,
        title: schemeToSave.title,
        rawText: schemeToSave.rawText,
        weeks: schemeToSave.weeks,
      });
      setDraftScheme(null);
      setSelectedSchemeId(saved.id);
      await refetchSchemes();
      toast.success("Scheme of Work updated!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingScheme(false);
    }
  };

  const handleDraftNoteFromWeek = async (scheme: any, week: SchemeWeek) => {
    const hints = [
      `Week ${week.weekNumber} (${scheme.termLabel || termLabel})`,
      week.subtopics?.length ? `Subtopics: ${week.subtopics.join("; ")}` : "",
      week.objectives?.length ? `Learning Objectives: ${week.objectives.join("; ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    openCreateModalForTopic({
      subId: scheme.subjectId,
      initialTopic: week.topic,
      initialTopics: week.subtopics || [week.topic],
      schemeLink: scheme.id ? { schemeId: scheme.id, weekNumber: week.weekNumber } : undefined,
    });

    setDrafting(true);
    try {
      const res = await teacherPortalApi.generateNoteDraft({
        subjectId: scheme.subjectId,
        topic: `${week.weekLabel || `Week ${week.weekNumber}`}: ${week.topic}`,
        mode: "FULL_NOTE",
        sourceTextOrHints: hints,
      });
      setTitle(res.title || `${week.weekLabel || `Week ${week.weekNumber}`}: ${week.topic}`);
      setTopicsCsv((res.topics || week.subtopics || []).join(", "));
      setContent(res.content || res.summary || "");
      toast.success(`Drafted Week ${week.weekNumber} lesson note!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setDrafting(false);
    }
  };

  const handleGenerateAllWeekNotes = async (scheme: any) => {
    const course = courses.find((c: any) => c.id === scheme.subjectId);
    if (!course) {
      toast.error("Assigned subject details not found.");
      return;
    }
    const pendingWeeks: SchemeWeek[] = (scheme.weeks || []).filter(
      (w: SchemeWeek) => !w.noteId || !noteById.has(w.noteId),
    );
    if (pendingWeeks.length === 0) {
      toast.info("Every week in this scheme already has a published lesson note!");
      return;
    }

    setBatchProgress({
      running: true,
      done: 0,
      total: pendingWeeks.length,
      label: `Preparing Week ${pendingWeeks[0].weekNumber}...`,
    });

    let updatedWeeks: SchemeWeek[] = [...(scheme.weeks || [])];
    let createdCount = 0;

    try {
      for (let i = 0; i < pendingWeeks.length; i++) {
        const wk = pendingWeeks[i];
        setBatchProgress({
          running: true,
          done: i,
          total: pendingWeeks.length,
          label: `Drafting & publishing ${wk.weekLabel || `Week ${wk.weekNumber}`}: ${wk.topic}...`,
        });

        const hints = [
          `${scheme.termLabel || termLabel} · ${wk.weekLabel || `Week ${wk.weekNumber}`}`,
          wk.subtopics?.length ? `Subtopics: ${wk.subtopics.join("; ")}` : "",
          wk.objectives?.length ? `Learning Objectives: ${wk.objectives.join("; ")}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        const draft = await teacherPortalApi.generateNoteDraft({
          subjectId: scheme.subjectId,
          topic: `${wk.weekLabel || `Week ${wk.weekNumber}`}: ${wk.topic}`,
          mode: "FULL_NOTE",
          sourceTextOrHints: hints,
        });

        const created = await teacherPortalApi.createNote({
          title: draft.title || `${wk.weekLabel || `Week ${wk.weekNumber}`}: ${wk.topic}`,
          summary: draft.content || draft.summary,
          courseCode: course.courseCode || "NOTE",
          subjectId: course.id,
          classId: course.classId,
          listsOfTopic:
            Array.isArray(draft.topics) && draft.topics.length > 0
              ? draft.topics
              : wk.subtopics || [wk.topic],
          alsoPostToClassHandouts: true,
        });

        updatedWeeks = updatedWeeks.map((w) =>
          w.weekNumber === wk.weekNumber ? { ...w, noteId: created?.id || null } : w,
        );
        createdCount++;
      }

      if (scheme.id) {
        await teacherPortalApi.saveScheme({
          id: scheme.id,
          subjectId: scheme.subjectId,
          termLabel: scheme.termLabel,
          title: scheme.title,
          weeks: updatedWeeks,
        });
      }
      await Promise.all([refetchNotes(), refetchSchemes()]);
      toast.success(`Generated & published ${createdCount} weekly lesson notes for this term!`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setBatchProgress(null);
    }
  };

  const handlePrintSchemePack = (scheme: any) => {
    const rowsText = (scheme.weeks || [])
      .map((w: SchemeWeek) => {
        const linkedNote = w.noteId ? noteById.get(w.noteId) : null;
        return [
          `=== ${w.weekLabel || `Week ${w.weekNumber}`}: ${w.topic} ===`,
          w.subtopics?.length ? `Subtopics: ${w.subtopics.join(", ")}` : "",
          w.objectives?.length ? `Objectives: ${w.objectives.join("; ")}` : "",
          linkedNote ? `Status: Lesson Note Published ("${linkedNote.title}")` : "Status: Pending note",
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");

    printBoardCopy(
      scheme.title || "Term Scheme of Work",
      `${scheme.termLabel || termLabel} · ${scheme.courseCode || ""} ${scheme.subjectName || ""}`,
      rowsText,
    );
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow={isTertiary ? "Handouts, Schemes & Royalties" : "Classroom Lesson Notes & Scheme Studio"}
        title={isTertiary ? "Course Notes & Scheme Studio" : "Lesson Notes & Scheme Studio"}
        subtitle={
          isTertiary
            ? "Upload course outlines, AI-draft week-by-week handouts, print board copies & manage payouts."
            : "Snap or paste your paper Scheme of Work per term, generate week-by-week lesson notes in 1 click, and print or share with students."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("SCHEME")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
            >
              <CalendarRange className="h-4 w-4" /> Scheme of Work
            </button>
            <button
              data-tour="notes-create"
              type="button"
              onClick={() => openCreateModalForTopic()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Create Lesson Note
            </button>
          </div>
        }
      />

      <div data-tour="notes-tabs" className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("NOTES")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "NOTES"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" /> Shared Lesson Notes ({notes.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("SCHEME")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "SCHEME"
              ? "bg-indigo-600 text-white"
              : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          }`}
        >
          <CalendarRange className="h-3.5 w-3.5" /> Scheme of Work &amp; Weekly Notes ({schemes.length})
        </button>
        {isTertiary && (
          <button
            type="button"
            onClick={() => setTab("ROYALTIES")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
              tab === "ROYALTIES"
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            }`}
          >
            <Landmark className="h-3.5 w-3.5" /> Lecturer Royalties &amp; NUBAN
          </button>
        )}
      </div>

      {tab === "NOTES" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
            >
              <option value="ALL">All Assigned {isTertiary ? "Courses" : "Subjects"}</option>
              {courses.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} · {c.name} ({c.className})
                </option>
              ))}
            </select>
            <select
              value={filterTermKey}
              onChange={(e) => setFilterTermKey(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              aria-label="Session and term"
            >
              <option value="ALL">All terms</option>
              {termSessions.map((sess: any) => (
                <optgroup key={sess.id} label={sess.name}>
                  <option value={`session:${sess.id}`}>{sess.name} · Whole session</option>
                  {(sess.terms || []).map((t: any) => (
                    <option key={t.id} value={`term:${t.id}`}>
                      {sess.name} · {t.name}
                      {t.isCurrent ? " (current)" : ""}
                      {t.isClosed ? " (Closed)" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {notesRes?.termFilterIgnored ? (
            <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              This term has no start and end dates yet, so all notes are shown. Ask your school admin to set the term dates.
            </p>
          ) : null}

          {shownNotes.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500 space-y-3">
              <BookOpen className="mx-auto h-9 w-9 text-indigo-400" />
              <p>
                {filterTermKey !== "ALL"
                  ? "No lesson notes were shared in this term."
                  : "No lesson notes shared yet. Create a note or upload your Term Scheme of Work to generate all weekly notes in one click!"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
              {shownNotes.map((n: any) => (
                <div
                  key={n.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                        {n.courseCode || "NOTE"} {n.className ? `· ${n.className}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await teacherPortalApi.deleteNote(n.id);
                          toast.success("Note removed");
                          await refetchNotes();
                        }}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {n.title}
                    </h3>
                    <p className="text-slate-500 line-clamp-3 whitespace-pre-wrap">
                      {n.summary || n.content}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewNote(n)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" /> Read
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditNoteModal(n)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        printBoardCopy(
                          n.title,
                          `${n.courseCode || ""} ${n.subjectName || ""} · ${n.className || ""}`,
                          n.summary || n.content || "",
                          n.listsOfTopic || [],
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1.5 font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                    >
                      <Printer className="h-3 w-3" /> Print Copy
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === "SCHEME" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          {/* Left: Import / Scan Teacher Paper Scheme */}
          <form
            onSubmit={handleParseScheme}
            className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4 self-start"
          >
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-indigo-500" />
                Upload or Paste Term Scheme of Work
              </h2>
              <p className="mt-1 text-slate-500">
                Snap a photo of your handwritten/printed Scheme paper, attach a PDF, or paste your weekly outline. We&apos;ll preserve every week so you can generate full lesson notes cleanly!
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block font-bold">Subject &amp; Class</label>
                  {coursesError && (
                    <button
                      type="button"
                      onClick={() => void refetchCourses()}
                      className="text-[11px] font-bold text-rose-600 underline cursor-pointer"
                    >
                      Retry load
                    </button>
                  )}
                </div>
                <select
                  value={activeSchemeSubjectId}
                  onChange={(e) => setSchemeSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  {coursesLoading ? (
                    <option value="">Loading subjects &amp; classes...</option>
                  ) : courses.length === 0 ? (
                    <option value="">
                      {coursesError
                        ? "Failed to load subjects (check backend server)"
                        : "No subjects assigned to this teacher yet"}
                    </option>
                  ) : (
                    courses.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.courseCode} · {c.name} ({c.className})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold">
                  {isTertiary ? "Semester" : "Term"}
                </label>
                <select
                  value={termLabel}
                  onChange={(e) => setTermLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                >
                  {(isTertiary
                    ? ["First Semester", "Second Semester", "Summer Semester"]
                    : ["First Term", "Second Term", "Third Term"]
                  ).map((tl) => (
                    <option key={tl} value={tl}>
                      {tl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold">
                Snap / Attach Paper Scheme (Photo, PDF, TXT)
              </label>
              {schemeFile ? (
                <div className="flex items-center justify-between rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-2">
                  <span className="truncate font-bold text-indigo-700 dark:text-indigo-300">
                    {schemeFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSchemeFile(null)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 px-3 py-3 font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50">
                  <Upload className="h-4 w-4" />
                  <span>Upload Photo of Paper Scheme or PDF</span>
                  <input
                    type="file"
                    accept="image/*,.pdf,.txt,.md"
                    capture="environment"
                    onChange={(e) => setSchemeFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div>
              <label className="mb-1 block font-bold">
                Or Type / Paste Weekly Outline
              </label>
              <textarea
                rows={6}
                value={schemeRawText}
                onChange={(e) => setSchemeRawText(e.target.value)}
                placeholder={`Example:\nWeek 1: Living & Non-Living Things (characteristics, classification)\nWeek 2: Family Health & Sanitation\nWeek 3: Environmental Pollution & Control\nWeek 4: The Solar System & Satellites`}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={parsingScheme}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {parsingScheme ? "Reading Paper & Splitting Weeks..." : "Parse into Weekly Studio"}
            </button>
          </form>

          {/* Right: Structured Week-by-Week Scheme Studio */}
          <div className="lg:col-span-7 space-y-4">
            {schemes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {schemes.map((s: any) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setDraftScheme(null);
                      setSelectedSchemeId(s.id);
                    }}
                    className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                      currentScheme?.id === s.id
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    }`}
                  >
                    {s.courseCode || "SUB"} · {s.termLabel} ({(s.weeks || []).length} wks)
                  </button>
                ))}
              </div>
            )}

            {!currentScheme ? (
              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2 text-slate-500">
                <CalendarRange className="mx-auto h-10 w-10 text-indigo-400" />
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  No Scheme of Work Loaded Yet
                </p>
                <p>
                  Upload a snapshot of your paper Scheme or paste your weekly topics on the left to unlock 1-click term lesson note generation!
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-600 dark:text-indigo-300">
                      {currentScheme.termLabel} · {currentScheme.courseCode || ""} {currentScheme.className || ""}
                    </span>
                    <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                      {currentScheme.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {(currentScheme.weeks || []).length} weeks ·{" "}
                      {(currentScheme.weeks || []).filter((w: SchemeWeek) => w.noteId && noteById.has(w.noteId)).length}{" "}
                      lesson notes published
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={Boolean(batchProgress?.running)}
                      onClick={() => void handleGenerateAllWeekNotes(currentScheme)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-extrabold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Generate All Week Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintSchemePack(currentScheme)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print Scheme
                    </button>
                    {currentScheme.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await teacherPortalApi.deleteScheme(currentScheme.id);
                          setSelectedSchemeId(null);
                          setDraftScheme(null);
                          toast.success("Scheme deleted");
                          await refetchSchemes();
                        }}
                        className="rounded-xl border border-rose-200 dark:border-rose-800 p-2 text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Delete scheme"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {batchProgress && (
                  <div className="rounded-2xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-bold text-indigo-700 dark:text-indigo-300">
                      <span>{batchProgress.label}</span>
                      <span>
                        {batchProgress.done}/{batchProgress.total}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-indigo-100 dark:bg-indigo-950 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all"
                        style={{
                          width: `${Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                  {(currentScheme.weeks || []).map((wk: SchemeWeek, idx: number) => {
                    const linkedNote = wk.noteId ? noteById.get(wk.noteId) : null;
                    return (
                      <div
                        key={`${wk.weekNumber}-${idx}`}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-indigo-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                {wk.weekLabel || `Week ${wk.weekNumber}`}
                              </span>
                              {linkedNote && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" /> Note Ready
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {wk.topic}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {linkedNote ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewNote(linkedNote)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                                >
                                  <Eye className="h-3 w-3" /> Open Note
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    printBoardCopy(
                                      linkedNote.title,
                                      `${wk.weekLabel || `Week ${wk.weekNumber}`} · ${currentScheme.courseCode || ""}`,
                                      linkedNote.summary || "",
                                      linkedNote.listsOfTopic || [],
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold cursor-pointer"
                                >
                                  <Printer className="h-3 w-3" /> Print
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleDraftNoteFromWeek(currentScheme, wk)}
                                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                              >
                                <Sparkles className="h-3 w-3" /> Generate Note
                              </button>
                            )}
                            <Link
                              href="/teacher/cbt"
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-300"
                            >
                              <GraduationCap className="h-3 w-3" /> CBT
                            </Link>
                          </div>
                        </div>

                        {wk.subtopics && wk.subtopics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {wk.subtopics.map((st, sIdx) => (
                              <span
                                key={sIdx}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                {st}
                              </span>
                            ))}
                          </div>
                        )}

                        {wk.objectives && wk.objectives.length > 0 && (
                          <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
                            <ListChecks className="h-3.5 w-3.5 shrink-0 text-emerald-500 mt-0.5" />
                            <span>{wk.objectives.join(" · ")}</span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add extra custom week row */}
                <button
                  type="button"
                  disabled={savingScheme}
                  onClick={async () => {
                    const nextNum =
                      Math.max(
                        0,
                        ...(currentScheme.weeks || []).map((w: SchemeWeek) => Number(w.weekNumber) || 0),
                      ) + 1;
                    const newTopic = await promptDialog({
                      title: `Add Week ${nextNum}`,
                      message: `Enter the topic for Week ${nextNum}:`,
                      placeholder: "e.g. Organic Chemistry Basics",
                      confirmLabel: "Add Week",
                      variant: "primary",
                    });
                    if (!newTopic?.trim()) return;
                    const updated = {
                      ...currentScheme,
                      weeks: [
                        ...(currentScheme.weeks || []),
                        {
                          weekNumber: nextNum,
                          weekLabel: `Week ${nextNum}`,
                          topic: newTopic.trim(),
                          subtopics: [],
                          objectives: [],
                        },
                      ],
                    };
                    void handleSaveCurrentScheme(updated);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-2 font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Another Week to Scheme
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard
              title="Net Royalties Earned"
              value={`₦${Number(royalties?.totalEarnedNaira ?? 0).toLocaleString()}`}
              icon={Landmark}
              accent="emerald"
            />
            <KpiCard
              title="Total Sales"
              value={royalties?.totalSalesCount ?? 0}
              icon={BookOpen}
              accent="indigo"
            />
            <KpiCard
              title="Settlement Bank"
              value={royalties?.payoutAccount?.accountNumber || "Not Configured"}
              subtitle={royalties?.payoutAccount?.bankName || "Add NUBAN below"}
              icon={Landmark}
              accent="amber"
            />
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const selectedBank = banks.find((b: any) => b.code === bankCode);
                await teacherPortalApi.configureNuban({
                  bankCode,
                  accountNumber,
                  bankName: selectedBank?.name,
                });
                toast.success("Lecturer payout bank updated!");
                await refetchRoyalties();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold">Configure Lecturer NUBAN Split Account</h3>
            <select
              required
              value={bankCode}
              onChange={(e) => setBankCode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Nigerian Bank *</option>
              {banks.map((b: any, idx: number) => (
                <option key={`${b.code}-${b.id ?? b.slug ?? idx}-${idx}`} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              required
              maxLength={10}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="10-digit NUBAN Account Number"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white cursor-pointer"
            >
              Save Settlement Account
            </button>
          </form>
        </div>
      )}

      {/* Author / Edit Lesson Note Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editingNoteId ? "Edit Class Lesson Note" : "Author & Share Lesson Note"}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              disabled={Boolean(editingNoteId)}
              value={activeSubjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
            >
              {courses.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} · {c.name} ({c.className})
                </option>
              ))}
            </select>
            <select
              value={genMode}
              onChange={(e) => setGenMode(e.target.value as any)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
            >
              <option value="FULL_NOTE">Full Board-Ready Lesson Note</option>
              <option value="SUMMARIZE">Concise Revision Summary</option>
            </select>
          </div>

          {!editingNoteId && (
            <div data-tour="notes-ai-topic" className="flex gap-2">
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic for AI Note Draft (e.g. Week 4: Osmosis & Diffusion)..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <button
                type="button"
                disabled={drafting || !topic.trim()}
                onClick={async () => {
                  setDrafting(true);
                  try {
                    const res = await teacherPortalApi.generateNoteDraft({
                      subjectId: activeSubjectId,
                      topic: topic.trim(),
                      mode: genMode,
                    });
                    setTitle(res.title || topic.trim());
                    setTopicsCsv((res.topics || []).join(", "));
                    setContent(res.content || res.summary || "");
                    toast.success("AI drafted note!");
                  } catch (err) {
                    toast.error(extractWebApiError(err));
                  } finally {
                    setDrafting(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> {drafting ? "Drafting..." : "AI Draft"}
              </button>
            </div>
          )}

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Lesson Note Title *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
          />

          <input
            value={topicsCsv}
            onChange={(e) => setTopicsCsv(e.target.value)}
            placeholder="Subtopics / tags (comma separated, optional)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <textarea
            data-tour="notes-content"
            rows={9}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Full lesson note content ready for blackboard copying & student reading..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono"
          />

          {!editingNoteId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 py-2">
              <label className="inline-flex items-center gap-1.5 font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{attachedFile ? attachedFile.name : "Attach PDF / Handout File (optional)"}</span>
                <input
                  type="file"
                  accept=".pdf,image/*,.doc,.docx,.ppt,.pptx"
                  onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              {attachedFile && (
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="text-rose-500 font-bold cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold cursor-pointer"
            >
              Cancel
            </button>
            {content.trim() && (
              <button
                type="button"
                onClick={() =>
                  printBoardCopy(
                    title.trim() || "Class Lesson Note",
                    courses.find((c: any) => c.id === activeSubjectId)?.name || "",
                    content,
                    topicsCsv
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 px-4 py-2.5 font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" /> Print Board Copy
              </button>
            )}
            <button
              data-tour="notes-publish"
              type="button"
              disabled={savingNote}
              onClick={() => void handleSaveNote()}
              className="flex-1 rounded-xl bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
            >
              {savingNote
                ? "Publishing..."
                : editingNoteId
                  ? "Save Changes"
                  : "Publish Note to Class & E-Library"}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Preview Note Modal */}
      <ModalDialog
        open={Boolean(previewNote)}
        onClose={() => setPreviewNote(null)}
        title={previewNote?.title || "Lesson Note"}
        maxWidthClass="max-w-3xl"
      >
        {previewNote && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-300">
                {previewNote.courseCode || "NOTE"} {previewNote.className ? `· ${previewNote.className}` : ""}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openEditNoteModal(previewNote)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printBoardCopy(
                      previewNote.title,
                      `${previewNote.courseCode || ""} · ${previewNote.className || ""}`,
                      previewNote.summary || previewNote.content || "",
                      previewNote.listsOfTopic || [],
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Board Copy
                </button>
              </div>
            </div>
            <div className="max-h-[60vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 whitespace-pre-wrap leading-relaxed text-sm">
              {previewNote.summary || previewNote.content}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
