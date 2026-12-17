"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Send, Trash2, X } from "lucide-react";
import type {
  ExamObjectiveQuestion,
  ExamPaperSections,
  ExamPaperSessionOption,
  ExamPaperView,
  ExamTheoryQuestion,
  UpdateExamPaperBody,
} from "@/lib/api/teacher-portal.api";

const LETTERS = ["A", "B", "C", "D", "E"];
const MAX_OBJECTIVES = 100;
const MAX_THEORY = 30;

const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-[13px] text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none";
const labelClass = "mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400";
const smallBtn =
  "inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed";

function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

interface EditorState {
  title: string;
  durationText: string;
  instructions: string;
  sessionId: string;
  termId: string;
  sections: ExamPaperSections;
}

function stateFromPaper(paper: ExamPaperView): EditorState {
  return {
    title: paper.title || "",
    durationText: paper.durationText || "",
    instructions: paper.instructions || "",
    sessionId: paper.sessionId || "",
    termId: paper.termId || "",
    sections: {
      objectives: {
        title: paper.sections.objectives.title || "Section A",
        instruction: paper.sections.objectives.instruction || "",
        questions: paper.sections.objectives.questions.map((q) => ({
          question: q.question || "",
          options: [...(q.options || [])],
          answer: q.answer || "",
        })),
      },
      theory: {
        title: paper.sections.theory.title || "Section B",
        instruction: paper.sections.theory.instruction || "",
        answerCount: paper.sections.theory.answerCount ?? null,
        questions: paper.sections.theory.questions.map((q) => ({
          question: q.question || "",
          marks: q.marks ?? null,
          guide: q.guide || "",
        })),
      },
    },
  };
}

/** Checks the paper before saving. Returns a message for the first problem, or null. */
function findProblem(s: EditorState): string | null {
  if (!s.title.trim()) return "Give the paper a title.";
  const objs = s.sections.objectives.questions;
  const theory = s.sections.theory.questions;
  if (objs.length + theory.length === 0) return "The paper needs at least one question.";
  for (let i = 0; i < objs.length; i++) {
    const q = objs[i];
    if (!q.question.trim()) return `Objective question ${i + 1} has no text.`;
    if (q.options.length < 2) return `Objective question ${i + 1} needs at least 2 options.`;
    const empty = q.options.findIndex((o) => !o.trim());
    if (empty >= 0) return `Objective question ${i + 1}: option ${LETTERS[empty]} is empty. Fill it in or remove it.`;
  }
  for (let i = 0; i < theory.length; i++) {
    if (!theory[i].question.trim()) return `Theory question ${i + 1} has no text.`;
  }
  return null;
}

function toBody(s: EditorState): UpdateExamPaperBody {
  return {
    title: s.title.trim(),
    durationText: s.durationText.trim(),
    instructions: s.instructions.trim(),
    ...(s.termId || s.sessionId ? { sessionId: s.sessionId || null, termId: s.termId || null } : {}),
    sections: {
      objectives: {
        ...s.sections.objectives,
        questions: s.sections.objectives.questions.map((q) => ({
          question: q.question.trim(),
          options: q.options.map((o) => o.trim()),
          answer: q.answer,
        })),
      },
      theory: {
        ...s.sections.theory,
        questions: s.sections.theory.questions.map((q) => ({
          question: q.question.trim(),
          marks: q.marks,
          guide: q.guide.trim(),
        })),
      },
    },
  };
}

export interface ExamPaperEditorProps {
  paper: ExamPaperView;
  sessions: ExamPaperSessionOption[];
  /** Saves the changes. Return true when it worked. */
  onSave: (body: UpdateExamPaperBody) => Promise<boolean>;
  /** Optional second button, e.g. "Save and send for approval". */
  sendAction?: { label: string; onSend: (body: UpdateExamPaperBody, changed: boolean) => Promise<void> };
  onCancel?: () => void;
}

export function ExamPaperEditor({ paper, sessions, onSave, sendAction, onCancel }: ExamPaperEditorProps) {
  const [initial] = useState(() => stateFromPaper(paper));
  const [state, setState] = useState<EditorState>(initial);
  const [busy, setBusy] = useState<"" | "save" | "send">("");

  const changed = useMemo(() => JSON.stringify(state) !== JSON.stringify(initial), [state, initial]);
  const optionsPerQuestion = Math.min(5, Math.max(3, Number(paper.settings?.optionsPerQuestion) || 4));

  const setSections = (fn: (s: ExamPaperSections) => ExamPaperSections) =>
    setState((prev) => ({ ...prev, sections: fn(prev.sections) }));

  const updateObjective = (i: number, patch: Partial<ExamObjectiveQuestion>) =>
    setSections((s) => ({
      ...s,
      objectives: {
        ...s.objectives,
        questions: s.objectives.questions.map((q, qi) => (qi === i ? { ...q, ...patch } : q)),
      },
    }));

  const setObjectives = (fn: (qs: ExamObjectiveQuestion[]) => ExamObjectiveQuestion[]) =>
    setSections((s) => ({ ...s, objectives: { ...s.objectives, questions: fn(s.objectives.questions) } }));

  const updateTheory = (i: number, patch: Partial<ExamTheoryQuestion>) =>
    setSections((s) => ({
      ...s,
      theory: {
        ...s.theory,
        questions: s.theory.questions.map((q, qi) => (qi === i ? { ...q, ...patch } : q)),
      },
    }));

  const setTheory = (fn: (qs: ExamTheoryQuestion[]) => ExamTheoryQuestion[]) =>
    setSections((s) => ({ ...s, theory: { ...s.theory, questions: fn(s.theory.questions) } }));

  const removeOption = (qi: number, oi: number) => {
    const q = state.sections.objectives.questions[qi];
    if (q.options.length <= 2) {
      toast.info("A question needs at least 2 options.");
      return;
    }
    const options = q.options.filter((_, i) => i !== oi);
    const answerIdx = LETTERS.indexOf(q.answer);
    let answer = q.answer;
    if (answerIdx === oi) answer = "";
    else if (answerIdx > oi) answer = LETTERS[answerIdx - 1];
    updateObjective(qi, { options, answer });
  };

  const periodValue = state.termId ? `term:${state.termId}` : state.sessionId ? `session:${state.sessionId}` : "";
  const onPeriodChange = (v: string) => {
    if (v.startsWith("term:")) {
      const termId = v.slice(5);
      const sess = sessions.find((s) => s.terms.some((t) => t.id === termId));
      setState((prev) => ({ ...prev, termId, sessionId: sess?.id || prev.sessionId }));
    } else if (v.startsWith("session:")) {
      setState((prev) => ({ ...prev, sessionId: v.slice(8), termId: "" }));
    }
  };

  const run = async (kind: "save" | "send") => {
    const problem = findProblem(state);
    if (problem) {
      toast.error(problem);
      return;
    }
    setBusy(kind);
    try {
      const body = toBody(state);
      if (kind === "save") await onSave(body);
      else await sendAction?.onSend(body, changed);
    } finally {
      setBusy("");
    }
  };

  const objectives = state.sections.objectives.questions;
  const theory = state.sections.theory.questions;

  return (
    <div className="space-y-5 text-xs">
      {/* Paper details */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">Paper details</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Paper title</label>
            <input
              value={state.title}
              onChange={(e) => setState((p) => ({ ...p, title: e.target.value }))}
              maxLength={120}
              placeholder="e.g. First Term Examination"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Time allowed (optional)</label>
            <input
              value={state.durationText}
              onChange={(e) => setState((p) => ({ ...p, durationText: e.target.value }))}
              maxLength={60}
              placeholder="e.g. 1 hour 30 minutes"
              className={inputClass}
            />
          </div>
          {sessions.length > 0 ? (
            <div className="sm:col-span-2">
              <label className={labelClass}>Session and term</label>
              <select value={periodValue} onChange={(e) => onPeriodChange(e.target.value)} className={inputClass}>
                {!periodValue ? <option value="">Choose session and term</option> : null}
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
          <div className="sm:col-span-2">
            <label className={labelClass}>General instructions (optional)</label>
            <textarea
              value={state.instructions}
              onChange={(e) => setState((p) => ({ ...p, instructions: e.target.value }))}
              maxLength={600}
              rows={2}
              placeholder="e.g. Write your name and class on the answer sheet."
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Objectives */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
            Objectives <span className="font-semibold text-slate-400">({objectives.length})</span>
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelClass}>Section name</label>
            <input
              value={state.sections.objectives.title}
              onChange={(e) => setSections((s) => ({ ...s, objectives: { ...s.objectives, title: e.target.value } }))}
              maxLength={80}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Section instruction</label>
            <input
              value={state.sections.objectives.instruction}
              onChange={(e) =>
                setSections((s) => ({ ...s, objectives: { ...s.objectives, instruction: e.target.value } }))
              }
              maxLength={300}
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-3">
          {objectives.map((q, qi) => (
            <div key={qi} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-700 dark:text-slate-200">Question {qi + 1}</p>
                <div className="flex items-center gap-1">
                  <button type="button" title="Move up" disabled={qi === 0} onClick={() => setObjectives((qs) => move(qs, qi, qi - 1))} className={smallBtn}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" title="Move down" disabled={qi === objectives.length - 1} onClick={() => setObjectives((qs) => move(qs, qi, qi + 1))} className={smallBtn}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete question"
                    onClick={() => setObjectives((qs) => qs.filter((_, i) => i !== qi))}
                    className={`${smallBtn} hover:text-rose-600`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                value={q.question}
                onChange={(e) => updateObjective(qi, { question: e.target.value })}
                rows={2}
                maxLength={1000}
                placeholder="Type the question"
                className={inputClass}
              />
              <p className="text-[11px] font-semibold text-slate-500">Options (tick the correct answer)</p>
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => (
                  <div key={oi} className="flex items-center gap-2">
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                      <input
                        type="radio"
                        name={`answer-${qi}`}
                        checked={q.answer === LETTERS[oi]}
                        onChange={() => updateObjective(qi, { answer: LETTERS[oi] })}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      {LETTERS[oi]}
                    </label>
                    <input
                      value={opt}
                      onChange={(e) =>
                        updateObjective(qi, { options: q.options.map((o, i) => (i === oi ? e.target.value : o)) })
                      }
                      maxLength={300}
                      placeholder={`Option ${LETTERS[oi]}`}
                      className={`${inputClass} ${q.answer === LETTERS[oi] ? "border-emerald-500 dark:border-emerald-600" : ""}`}
                    />
                    <button type="button" title="Remove option" onClick={() => removeOption(qi, oi)} className={smallBtn}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {q.options.length < 5 ? (
                  <button
                    type="button"
                    onClick={() => updateObjective(qi, { options: [...q.options, ""] })}
                    className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:text-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add option
                  </button>
                ) : (
                  <span />
                )}
                {!q.answer ? <span className="font-bold text-rose-600">Pick the correct answer</span> : null}
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={objectives.length >= MAX_OBJECTIVES}
          onClick={() =>
            setObjectives((qs) => [...qs, { question: "", options: Array.from({ length: optionsPerQuestion }, () => ""), answer: "" }])
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-700 px-3 py-2 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" /> Add objective question
        </button>
      </div>

      {/* Theory */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
          Theory <span className="font-semibold text-slate-400">({theory.length})</span>
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className={labelClass}>Section name</label>
            <input
              value={state.sections.theory.title}
              onChange={(e) => setSections((s) => ({ ...s, theory: { ...s.theory, title: e.target.value } }))}
              maxLength={80}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Section instruction</label>
            <input
              value={state.sections.theory.instruction}
              onChange={(e) => setSections((s) => ({ ...s, theory: { ...s.theory, instruction: e.target.value } }))}
              maxLength={300}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Students answer only (optional)</label>
            <input
              type="number"
              min={1}
              max={MAX_THEORY}
              value={state.sections.theory.answerCount ?? ""}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                setSections((s) => ({
                  ...s,
                  theory: { ...s.theory, answerCount: Number.isFinite(n) && n > 0 ? n : null },
                }));
              }}
              placeholder="All"
              className={inputClass}
            />
          </div>
        </div>
        {state.sections.theory.answerCount && state.sections.theory.answerCount >= theory.length ? (
          <p className="text-[11px] font-semibold text-amber-600">
            This number must be less than the number of theory questions, or students will answer all.
          </p>
        ) : null}

        <div className="space-y-3">
          {theory.map((q, qi) => (
            <div key={qi} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-700 dark:text-slate-200">Question {qi + 1}</p>
                <div className="flex items-center gap-1">
                  <button type="button" title="Move up" disabled={qi === 0} onClick={() => setTheory((qs) => move(qs, qi, qi - 1))} className={smallBtn}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" title="Move down" disabled={qi === theory.length - 1} onClick={() => setTheory((qs) => move(qs, qi, qi + 1))} className={smallBtn}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete question"
                    onClick={() => setTheory((qs) => qs.filter((_, i) => i !== qi))}
                    className={`${smallBtn} hover:text-rose-600`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                value={q.question}
                onChange={(e) => updateTheory(qi, { question: e.target.value })}
                rows={3}
                maxLength={2000}
                placeholder="Type the question (you can include parts a, b, c)"
                className={inputClass}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <div>
                  <label className={labelClass}>Marks (optional)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={q.marks ?? ""}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      updateTheory(qi, { marks: Number.isFinite(n) && n > 0 ? Math.min(100, n) : null });
                    }}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className={labelClass}>Marking guide (not printed on the question paper)</label>
                  <textarea
                    value={q.guide}
                    onChange={(e) => updateTheory(qi, { guide: e.target.value })}
                    rows={2}
                    maxLength={2000}
                    placeholder="Key points the answer should have"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={theory.length >= MAX_THEORY}
          onClick={() => setTheory((qs) => [...qs, { question: "", marks: null, guide: "" }])}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-indigo-300 dark:border-indigo-700 px-3 py-2 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" /> Add theory question
        </button>
      </div>

      {/* Actions */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-3 backdrop-blur">
        {changed ? <span className="mr-auto font-semibold text-amber-600">You have unsaved changes.</span> : null}
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={Boolean(busy)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void run("save")}
          disabled={Boolean(busy) || !changed}
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-4 py-2 font-bold text-indigo-700 dark:text-indigo-300 disabled:opacity-50"
        >
          {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save
        </button>
        {sendAction ? (
          <button
            type="button"
            onClick={() => void run("send")}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy === "send" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {sendAction.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}
