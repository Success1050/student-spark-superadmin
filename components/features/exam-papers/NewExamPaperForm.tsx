"use client";

import React, { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileUp, Loader2, Sparkles, X } from "lucide-react";
import {
  teacherPortalApi,
  type ExamPaperDifficulty,
  type ExamPaperMode,
  type ExamPaperOptions,
  type ExamPaperView,
  type GenerateExamPaperBody,
} from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";

const MAX_OBJECTIVES = 100;
const MAX_THEORY = 30;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_NOTES = 10;

const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none";
const labelClass = "mb-1.5 block text-[11px] font-bold text-slate-500 dark:text-slate-400";
const cardClass = "rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3";

function chip(active: boolean) {
  return `rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${
    active
      ? "border-indigo-600 bg-indigo-600 text-white"
      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-300"
  }`;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function guessMime(name: string, type: string) {
  if (type) return type;
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".png")) return "image/png";
  if (/\.(jpe?g)$/.test(lower)) return "image/jpeg";
  return "application/octet-stream";
}

export function NewExamPaperForm({
  options,
  onGenerated,
  onCancel,
}: {
  options: ExamPaperOptions;
  onGenerated: (paper: ExamPaperView) => void;
  onCancel: () => void;
}) {
  const classes = options.classes;
  const sessions = options.sessions;

  // Never default to a closed term: current term if open, else the first open one.
  const openTerms = sessions.flatMap((s) => s.terms.filter((t) => !t.isClosed).map((t) => ({ ...t, sessionId: s.id })));
  const currentSession = sessions.find((s) => s.isCurrent && !s.isClosed) || sessions.find((s) => !s.isClosed);
  const currentTerm =
    openTerms.find((t) => t.isCurrent) ||
    openTerms.find((t) => t.sessionId === currentSession?.id) ||
    openTerms[0];
  const noOpenTerm =
    Boolean(options.allTermsClosed) ||
    (sessions.length > 0 && !currentTerm && !sessions.some((s) => s.terms.length === 0 && !s.isClosed));

  const [classId, setClassId] = useState(classes.length === 1 ? classes[0].id : "");
  const [subjectId, setSubjectId] = useState(
    classes.length === 1 && classes[0].subjects.length === 1 ? classes[0].subjects[0].id : "",
  );
  const [periodKey, setPeriodKey] = useState(
    currentTerm
      ? `term:${currentTerm.id}`
      : currentSession && currentSession.terms.length === 0
        ? `session:${currentSession.id}`
        : "",
  );
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [durationText, setDurationText] = useState("");
  const [mode, setMode] = useState<ExamPaperMode>("BOTH");
  const [countMode, setCountMode] = useState<"EXACT" | "PERCENT">("EXACT");
  const [objectiveCount, setObjectiveCount] = useState("20");
  const [theoryCount, setTheoryCount] = useState("5");
  const [totalQuestions, setTotalQuestions] = useState("30");
  const [objectivePercent, setObjectivePercent] = useState(75);
  const [optionsPerQuestion, setOptionsPerQuestion] = useState(4);
  const [theoryAnswerCount, setTheoryAnswerCount] = useState("");
  const [difficulty, setDifficulty] = useState<ExamPaperDifficulty>("MEDIUM");
  const [includeMarkingGuide, setIncludeMarkingGuide] = useState(true);
  const [file, setFile] = useState<{ name: string; mimeType: string; base64: string; size: number } | null>(null);
  const [noteIds, setNoteIds] = useState<string[]>([]);
  const [noteText, setNoteText] = useState("");
  const [generating, setGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedClass = classes.find((c) => c.id === classId);
  const subjects = useMemo(() => selectedClass?.subjects || [], [selectedClass]);

  const chooseSubject = (id: string) => {
    if (id !== subjectId) setNoteIds([]);
    setSubjectId(id);
  };

  // Picks the only subject automatically; clears a subject that is not in the chosen class.
  const chooseClass = (id: string) => {
    setClassId(id);
    const list = classes.find((c) => c.id === id)?.subjects || [];
    if (list.length === 1) chooseSubject(list[0].id);
    else if (!list.some((s) => s.id === subjectId)) chooseSubject("");
  };

  const termName = useMemo(() => {
    if (!periodKey.startsWith("term:")) return "";
    const id = periodKey.slice(5);
    for (const s of sessions) {
      const t = s.terms.find((x) => x.id === id);
      if (t) return t.name;
    }
    return "";
  }, [periodKey, sessions]);

  const defaultTitle = termName ? `${termName} Examination` : "Examination";
  const effectiveTitle = titleTouched ? title : defaultTitle;

  const { data: notes = [], isLoading: notesLoading } = useQuery({
    queryKey: ["web", "teacher", "notes", subjectId],
    queryFn: () => teacherPortalApi.notes(subjectId),
    enabled: Boolean(subjectId),
  });

  // Live counts for the "Percentage" option.
  const percentCounts = useMemo(() => {
    const total = clamp(parseInt(totalQuestions, 10) || 0, 0, MAX_OBJECTIVES + MAX_THEORY);
    const obj = Math.min(MAX_OBJECTIVES, Math.round((total * objectivePercent) / 100));
    const th = Math.min(MAX_THEORY, total - obj);
    return { total, obj, th };
  }, [totalQuestions, objectivePercent]);

  const wantsObjectives = mode !== "THEORY";
  const wantsTheory = mode !== "OBJECTIVES";
  const usePercent = mode === "BOTH" && countMode === "PERCENT";

  const finalObjectives = !wantsObjectives
    ? 0
    : usePercent
      ? percentCounts.obj
      : clamp(parseInt(objectiveCount, 10) || 0, 0, MAX_OBJECTIVES);
  const finalTheory = !wantsTheory
    ? 0
    : usePercent
      ? percentCounts.th
      : clamp(parseInt(theoryCount, 10) || 0, 0, MAX_THEORY);

  const onPickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!/\.(pdf|docx|txt|jpe?g|png)$/i.test(picked.name)) {
      toast.error("Please pick a PDF, Word (.docx), text (.txt) or photo (JPG/PNG) file.");
      return;
    }
    if (picked.size > MAX_FILE_BYTES) {
      toast.error("This file is too big. The limit is 10MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      setFile({ name: picked.name, mimeType: guessMime(picked.name, picked.type), base64, size: picked.size });
    };
    reader.onerror = () => toast.error("Could not read this file. Please try another one.");
    reader.readAsDataURL(picked);
  };

  const toggleNote = (id: string) => {
    setNoteIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_NOTES) {
        toast.info(`You can pick up to ${MAX_NOTES} notes.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleGenerate = async () => {
    if (noOpenTerm) return void toast.error("No open term. Ask your school admin to open the next term.");
    if (sessions.length > 0 && !periodKey) return void toast.error("Choose an open session and term.");
    if (!classId) return void toast.error("Choose the class first.");
    if (!subjectId) return void toast.error("Choose the subject.");
    if (!effectiveTitle.trim()) return void toast.error("Give the paper a title.");
    if (finalObjectives + finalTheory === 0) return void toast.error("Ask for at least one question.");
    if (!file && noteIds.length === 0 && noteText.trim().length < 40) {
      toast.error("Add your notes first: upload a file, tick a lesson note, or paste the topics you taught.");
      return;
    }

    const answerOnly = parseInt(theoryAnswerCount, 10);
    const body: GenerateExamPaperBody = {
      subjectId,
      classId,
      sessionId: periodKey.startsWith("session:") ? periodKey.slice(8) : undefined,
      termId: periodKey.startsWith("term:") ? periodKey.slice(5) : undefined,
      title: effectiveTitle.trim(),
      durationText: durationText.trim() || undefined,
      mode,
      difficulty,
      optionsPerQuestion: wantsObjectives ? optionsPerQuestion : undefined,
      theoryAnswerCount:
        wantsTheory && Number.isFinite(answerOnly) && answerOnly > 0 ? answerOnly : undefined,
      includeMarkingGuide: wantsTheory ? includeMarkingGuide : undefined,
      noteIds: noteIds.length ? noteIds : undefined,
      noteText: noteText.trim() || undefined,
      fileBase64: file?.base64,
      fileName: file?.name,
      mimeType: file?.mimeType,
    };
    if (usePercent) {
      body.totalQuestions = percentCounts.total;
      body.objectivePercent = objectivePercent;
    } else {
      body.objectiveCount = finalObjectives;
      body.theoryCount = finalTheory;
    }
    if (periodKey.startsWith("term:")) {
      const termId = periodKey.slice(5);
      body.sessionId = sessions.find((s) => s.terms.some((t) => t.id === termId))?.id;
    }

    setGenerating(true);
    try {
      const paper = await teacherPortalApi.generateExamPaper(body);
      toast.success("Your questions are ready. Check them, make any changes, then send for approval.");
      onGenerated(paper);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setGenerating(false);
    }
  };

  if (classes.length === 0) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs font-semibold text-amber-800 dark:text-amber-200">
        You have no class or subject assigned yet. Ask your school admin to assign you a subject, then come back.
      </div>
    );
  }

  return (
    <div className="relative space-y-4 text-xs">
      {generating ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-6 text-center shadow-2xl">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-600" />
            <p className="mt-3 text-sm font-extrabold text-slate-900 dark:text-white">Writing your questions…</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This can take up to 2 minutes. Please keep this page open.
            </p>
          </div>
        </div>
      ) : null}

      {noOpenTerm ? (
        <ClosedTermBanner message="No open term — ask your school admin to open the next term." />
      ) : null}

      {/* 1. Class and subject */}
      <div data-tour="exam-paper-class" className={cardClass}>
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">1. Class and subject</p>
        <div>
          <p className={labelClass}>Class</p>
          <div className="flex flex-wrap gap-1.5">
            {classes.map((c) => (
              <button key={c.id} type="button" onClick={() => chooseClass(c.id)} className={chip(classId === c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </div>
        {classId ? (
          <div>
            <p className={labelClass}>Subject</p>
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((s) => (
                <button key={s.id} type="button" onClick={() => chooseSubject(s.id)} className={chip(subjectId === s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* 2. Paper details */}
      <div className={cardClass}>
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">2. Paper details</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {sessions.length > 0 ? (
            <div className="sm:col-span-2">
              <label className={labelClass}>Session and term</label>
              <select value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className={inputClass}>
                {!periodKey ? <option value="">No open term</option> : null}
                {sessions.map((sess) => (
                  <optgroup key={sess.id} label={`${sess.name}${sess.isClosed ? " (Closed)" : ""}`}>
                    {sess.terms.length === 0 ? (
                      <option value={`session:${sess.id}`} disabled={Boolean(sess.isClosed)}>
                        {sess.name}
                        {sess.isClosed ? " (Closed)" : ""}
                      </option>
                    ) : null}
                    {sess.terms.map((t) => (
                      <option key={t.id} value={`term:${t.id}`} disabled={Boolean(t.isClosed)}>
                        {sess.name} · {t.name}
                        {t.isCurrent ? " (current)" : ""}
                        {t.isClosed ? " (Closed)" : ""}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <label className={labelClass}>Paper title</label>
            <input
              value={effectiveTitle}
              onChange={(e) => {
                setTitleTouched(true);
                setTitle(e.target.value);
              }}
              maxLength={120}
              placeholder="e.g. First CA Test"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Time allowed (optional)</label>
            <input
              value={durationText}
              onChange={(e) => setDurationText(e.target.value)}
              maxLength={60}
              placeholder="e.g. 1 hour 30 minutes"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* 3. Questions */}
      <div className={cardClass}>
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">3. Questions</p>
        <div data-tour="exam-paper-type">
          <p className={labelClass}>Type of questions</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["OBJECTIVES", "Objectives only"],
                ["THEORY", "Theory only"],
                ["BOTH", "Objectives and theory"],
              ] as Array<[ExamPaperMode, string]>
            ).map(([v, label]) => (
              <button key={v} type="button" onClick={() => setMode(v)} className={chip(mode === v)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {mode === "BOTH" ? (
          <div>
            <p className={labelClass}>How many questions</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setCountMode("EXACT")} className={chip(countMode === "EXACT")}>
                Exact numbers
              </button>
              <button type="button" onClick={() => setCountMode("PERCENT")} className={chip(countMode === "PERCENT")}>
                Percentage
              </button>
            </div>
          </div>
        ) : null}

        {usePercent ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Total number of questions</label>
              <input
                type="number"
                min={1}
                max={MAX_OBJECTIVES + MAX_THEORY}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Objectives: {objectivePercent}%</label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={objectivePercent}
                onChange={(e) => setObjectivePercent(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
            <p className="sm:col-span-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300">
              That makes {percentCounts.obj} objective and {percentCounts.th} theory question
              {percentCounts.th === 1 ? "" : "s"}.
              {percentCounts.th >= MAX_THEORY || percentCounts.obj >= MAX_OBJECTIVES
                ? ` (Most allowed: ${MAX_OBJECTIVES} objectives, ${MAX_THEORY} theory.)`
                : ""}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {wantsObjectives ? (
              <div>
                <label className={labelClass}>Number of objective questions (most {MAX_OBJECTIVES})</label>
                <input
                  type="number"
                  min={1}
                  max={MAX_OBJECTIVES}
                  value={objectiveCount}
                  onChange={(e) => setObjectiveCount(e.target.value)}
                  className={inputClass}
                />
              </div>
            ) : null}
            {wantsTheory ? (
              <div>
                <label className={labelClass}>Number of theory questions (most {MAX_THEORY})</label>
                <input
                  type="number"
                  min={1}
                  max={MAX_THEORY}
                  value={theoryCount}
                  onChange={(e) => setTheoryCount(e.target.value)}
                  className={inputClass}
                />
              </div>
            ) : null}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {wantsObjectives ? (
            <div>
              <p className={labelClass}>Options per objective question</p>
              <div className="flex flex-wrap gap-1.5">
                {[3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setOptionsPerQuestion(n)} className={chip(optionsPerQuestion === n)}>
                    {n} (A–{["C", "D", "E"][n - 3]})
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Tip: 3 options suit lower primary classes.</p>
            </div>
          ) : null}
          {wantsTheory ? (
            <div>
              <label className={labelClass}>Students answer only (optional)</label>
              <input
                type="number"
                min={1}
                max={MAX_THEORY}
                value={theoryAnswerCount}
                onChange={(e) => setTheoryAnswerCount(e.target.value)}
                placeholder="Leave empty to answer all"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-slate-500">E.g. 4 means &ldquo;Answer only 4 questions&rdquo; in the theory part.</p>
            </div>
          ) : null}
        </div>

        <div>
          <p className={labelClass}>How hard</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["EASY", "Easy"],
                ["MEDIUM", "Medium"],
                ["HARD", "Hard"],
                ["MIXED", "Mixed"],
              ] as Array<[ExamPaperDifficulty, string]>
            ).map(([v, label]) => (
              <button key={v} type="button" onClick={() => setDifficulty(v)} className={chip(difficulty === v)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {wantsTheory ? (
          <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={includeMarkingGuide}
              onChange={(e) => setIncludeMarkingGuide(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            Write a marking guide for the theory questions
          </label>
        ) : null}
      </div>

      {/* 4. Notes */}
      <div data-tour="exam-paper-notes" className={cardClass}>
        <div>
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">4. Your notes</p>
          <p className="text-[11px] text-slate-500">
            Questions are written only from what you give here. Use one or more of the ways below.
          </p>
        </div>

        <div>
          <p className={labelClass}>Upload a file (PDF, Word, text or photo, up to 10MB)</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,application/pdf,text/plain,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={onPickFile}
            className="hidden"
          />
          {file ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2">
              <span className="truncate font-bold text-emerald-800 dark:text-emerald-300">
                {file.name} ({(file.size / 1024 / 1024).toFixed(1)}MB)
              </span>
              <button type="button" onClick={() => setFile(null)} className="text-slate-500 hover:text-rose-600" title="Remove file">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-300 hover:border-indigo-400"
            >
              <FileUp className="h-4 w-4" /> Choose file
            </button>
          )}
        </div>

        <div>
          <p className={labelClass}>Tick your lesson notes for this subject</p>
          {!subjectId ? (
            <p className="text-[11px] text-slate-400">Choose the subject first to see your notes.</p>
          ) : notesLoading ? (
            <p className="text-[11px] text-slate-400">Loading your notes…</p>
          ) : notes.length === 0 ? (
            <p className="text-[11px] text-slate-400">No lesson notes for this subject yet.</p>
          ) : (
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-2">
              {notes.map((n) => (
                <label
                  key={n.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <input
                    type="checkbox"
                    checked={noteIds.includes(n.id)}
                    onChange={() => toggleNote(n.id)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  <span className="truncate font-semibold text-slate-700 dark:text-slate-200">{n.title}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className={labelClass}>Or paste / type the topics you taught</label>
          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={5}
            placeholder="Paste your notes here, or list the topics and key points you taught this term."
            className={inputClass}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={generating}
          className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-600 dark:text-slate-300"
        >
          Cancel
        </button>
        <button
          data-tour="exam-paper-generate"
          type="button"
          onClick={() => void handleGenerate()}
          disabled={generating || noOpenTerm}
          title={noOpenTerm ? "No open term — ask your school admin to open the next term" : undefined}
          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-5 py-2.5 text-[13px] font-bold text-white disabled:opacity-60"
        >
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Write my questions
        </button>
      </div>
    </div>
  );
}
