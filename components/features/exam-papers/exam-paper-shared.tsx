"use client";

import React from "react";
import { toast } from "sonner";
import type { ExamPaperStatus, ExamPaperView } from "@/lib/api/teacher-portal.api";
import {
  buildExamPaperHtml,
  examPaperFileName,
  type ExamPaperPrintVariant,
} from "@/lib/utils/exam-paper-html";
import { printReportCardHtml } from "@/lib/utils/report-card-html";

export const EXAM_STATUS_LABELS: Record<ExamPaperStatus, string> = {
  DRAFT: "Draft",
  PENDING_REVIEW: "Waiting for approval",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
};

const STATUS_CLASSES: Record<ExamPaperStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  PENDING_REVIEW: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  CHANGES_REQUESTED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  APPROVED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  EASY: "Easy",
  MEDIUM: "Medium",
  HARD: "Hard",
  MIXED: "Mixed",
};

export function ExamStatusChip({ status }: { status: ExamPaperStatus }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
        STATUS_CLASSES[status] || STATUS_CLASSES.DRAFT
      }`}
    >
      {EXAM_STATUS_LABELS[status] || status}
    </span>
  );
}

export function formatExamDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

export function questionCountText(objectives: number, theory: number) {
  const parts: string[] = [];
  if (objectives) parts.push(`${objectives} objective${objectives === 1 ? "" : "s"}`);
  if (theory) parts.push(`${theory} theory`);
  return parts.join(" · ") || "No questions";
}

/**
 * Opens the printable paper in a hidden frame and starts printing (the user can pick "Save as PDF").
 * Waits for the school logo to load first, like the broadsheet PDF.
 */
export function printExamPaper(paper: ExamPaperView, variant: ExamPaperPrintVariant) {
  if (typeof window === "undefined") return;
  try {
    const html = buildExamPaperHtml(paper, variant);
    // Browsers name the saved PDF after the page title.
    const oldTitle = document.title;
    document.title = examPaperFileName(paper, variant);
    printReportCardHtml(html);
    setTimeout(() => {
      document.title = oldTitle;
    }, 4000);
  } catch {
    toast.error("Could not open the print window. Please try again.");
  }
}

const LETTERS = ["A", "B", "C", "D", "E"];

/** The paper shown on screen the way it looks when printed. */
export function ExamPaperPreview({ paper, showAnswers }: { paper: ExamPaperView; showAnswers: boolean }) {
  const obj = paper.sections.objectives;
  const th = paper.sections.theory;
  const period = [paper.sessionName, paper.termName].filter(Boolean).join(" · ");
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 sm:p-8 text-[13px] leading-relaxed text-slate-900 dark:text-slate-100">
      <div className="border-b-2 border-slate-800 dark:border-slate-300 pb-3 text-center">
        {paper.school?.name ? (
          <p className="text-base font-extrabold uppercase tracking-wide">{paper.school.name}</p>
        ) : null}
        {paper.school?.address ? <p className="text-[11px] text-slate-500">{paper.school.address}</p> : null}
        <p className="mt-1 text-sm font-bold">{paper.title}</p>
        {period ? <p className="text-[11px] text-slate-500">{period}</p> : null}
        <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[12px] font-semibold">
          <span>Subject: {paper.subjectName}</span>
          <span>Class: {paper.className}</span>
          {paper.durationText ? <span>Time: {paper.durationText}</span> : null}
        </div>
      </div>
      {paper.instructions ? (
        <p className="mt-3 text-[12px]">
          <span className="font-bold">Instructions: </span>
          {paper.instructions}
        </p>
      ) : null}

      {obj.questions.length > 0 ? (
        <div className="mt-5">
          <p className="font-extrabold uppercase">{obj.title}</p>
          {obj.instruction ? <p className="text-[12px] italic text-slate-600 dark:text-slate-400">{obj.instruction}</p> : null}
          <ol className="mt-2 space-y-3">
            {obj.questions.map((q, i) => (
              <li key={i} className="break-inside-avoid">
                <p>
                  <span className="font-bold">{i + 1}. </span>
                  <span className="whitespace-pre-wrap">{q.question}</span>
                </p>
                <div className="mt-1 grid grid-cols-1 gap-x-4 gap-y-0.5 pl-5 sm:grid-cols-2">
                  {q.options.map((opt, oi) => {
                    const isAnswer = showAnswers && q.answer === LETTERS[oi];
                    return (
                      <span
                        key={oi}
                        className={
                          isAnswer
                            ? "rounded-md bg-emerald-100 px-1.5 font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : ""
                        }
                      >
                        ({LETTERS[oi].toLowerCase()}) {opt}
                      </span>
                    );
                  })}
                </div>
                {showAnswers && !q.answer ? (
                  <p className="pl-5 text-[11px] font-bold text-rose-600">No correct answer picked yet.</p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {th.questions.length > 0 ? (
        <div className="mt-6">
          <p className="font-extrabold uppercase">{th.title}</p>
          {th.instruction ? <p className="text-[12px] italic text-slate-600 dark:text-slate-400">{th.instruction}</p> : null}
          <ol className="mt-2 space-y-3">
            {th.questions.map((q, i) => (
              <li key={i}>
                <p>
                  <span className="font-bold">{i + 1}. </span>
                  <span className="whitespace-pre-wrap">{q.question}</span>
                  {q.marks ? <span className="ml-1 text-[11px] font-bold text-slate-500">({q.marks} marks)</span> : null}
                </p>
                {showAnswers && q.guide ? (
                  <p className="mt-1 whitespace-pre-wrap rounded-lg bg-emerald-50 px-3 py-2 text-[12px] text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                    <span className="font-bold">Marking guide: </span>
                    {q.guide}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
