/**
 * Printable exam paper (and answer key) as a full HTML document.
 * Keep this file IDENTICAL in:
 *   studentspark-superadmin/lib/utils/exam-paper-html.ts
 *   student-companion-mobile-app/utils/examPaperHtml.ts
 * Web prints it from a hidden window ("Save as PDF"); mobile renders it with expo-print.
 */

export interface ExamPaperPrintData {
  title: string;
  className: string;
  subjectName: string;
  sessionName?: string | null;
  termName?: string | null;
  durationText?: string | null;
  instructions?: string | null;
  teacherName?: string | null;
  sections: {
    objectives: {
      title?: string;
      instruction?: string;
      questions: Array<{ question: string; options: string[]; answer?: string }>;
    };
    theory: {
      title?: string;
      instruction?: string;
      answerCount?: number | null;
      questions: Array<{ question: string; marks?: number | null; guide?: string }>;
    };
  };
  school?: { name?: string | null; logoUrl?: string | null; address?: string | null } | null;
}

export type ExamPaperPrintVariant = 'QUESTIONS' | 'ANSWER_KEY';

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const OPTION_LETTERS = ['a', 'b', 'c', 'd', 'e'];

export function buildExamPaperHtml(
  paper: ExamPaperPrintData,
  variant: ExamPaperPrintVariant = 'QUESTIONS',
): string {
  const school = paper.school || {};
  const objectives = paper.sections?.objectives?.questions || [];
  const theory = paper.sections?.theory?.questions || [];
  const both = objectives.length > 0 && theory.length > 0;
  const isKey = variant === 'ANSWER_KEY';

  // "SECOND TERM EXAMINATION 2024/2025 SESSION"
  const titleLine = [paper.title, paper.sessionName ? `${paper.sessionName} Session` : '']
    .filter(Boolean)
    .join(' ');

  const header = `
    <div class="head">
      ${school.logoUrl ? `<img class="logo" src="${esc(school.logoUrl)}" alt="" />` : ''}
      <div class="school">${esc(school.name || '')}</div>
      ${school.address ? `<div class="address">${esc(school.address)}</div>` : ''}
      <div class="title">${esc(titleLine)}${isKey ? ' — ANSWER KEY' : ''}</div>
    </div>
    <div class="meta"><b>CLASS:</b> ${esc(paper.className)}</div>
    <div class="meta"><b>SUBJECT:</b> ${esc(paper.subjectName)}</div>
    ${paper.durationText ? `<div class="meta"><b>TIME:</b> ${esc(paper.durationText)}</div>` : ''}
    ${
      isKey
        ? paper.teacherName
          ? `<div class="meta"><b>TEACHER:</b> ${esc(paper.teacherName)}</div>`
          : ''
        : `<div class="meta name"><b>NAME</b><span class="dots"></span></div>`
    }
    ${!isKey && paper.instructions ? `<div class="general">${esc(paper.instructions)}</div>` : ''}
  `;

  // Like the usual school paper: Section A's instruction sits on the left with no heading;
  // Section B gets a centred, underlined heading and a centred instruction.
  const sectionHeading = (
    title: string | undefined,
    fallback: string,
    instruction: string | undefined,
    centred: boolean,
  ) => `
    ${centred ? `<div class="sec-title">${esc((title || fallback).toUpperCase())}</div>` : ''}
    ${instruction ? `<div class="sec-ins${centred ? ' centre' : ''}">${esc(instruction)}</div>` : ''}
  `;

  let objHtml = '';
  if (objectives.length) {
    const items = objectives
      .map((q, i) => {
        if (isKey) {
          const idx = Math.max(0, ['A', 'B', 'C', 'D', 'E'].indexOf(String(q.answer || '').toUpperCase()));
          const text = q.options?.[idx] ?? '';
          return `<li><span class="q">${esc(q.question)}</span><div class="ans">Answer: (${OPTION_LETTERS[idx]}) ${esc(text)}</div></li>`;
        }
        const opts = (q.options || [])
          .map((o, oi) => `<span class="opt">(${OPTION_LETTERS[oi]}) ${esc(o)}</span>`)
          .join(' ');
        return `<li><span class="q">${esc(q.question)}</span> ${opts}</li>`;
      })
      .join('');
    objHtml = `
      <div class="section">
        ${sectionHeading(paper.sections.objectives.title, 'Section A', paper.sections.objectives.instruction, false)}
        <ol class="list">${items}</ol>
      </div>`;
  }

  let theoryHtml = '';
  if (theory.length) {
    const items = theory
      .map((q) => {
        const marks = q.marks ? ` <span class="marks">(${q.marks} mark${q.marks === 1 ? '' : 's'})</span>` : '';
        const guide = isKey && q.guide ? `<div class="ans">Marking guide: ${esc(q.guide)}</div>` : '';
        return `<li><span class="q">${esc(q.question)}</span>${marks}${guide}</li>`;
      })
      .join('');
    theoryHtml = `
      <div class="section">
        ${sectionHeading(paper.sections.theory.title, 'Section B', paper.sections.theory.instruction, both)}
        <ol class="list">${items}</ol>
      </div>`;
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(`${paper.subjectName} - ${paper.className} - ${paper.title}`)}</title>
<style>
  @page { size: A4; margin: 16mm 16mm 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Calibri, "Segoe UI", Arial, sans-serif; color: #000; font-size: 13.5pt; line-height: 1.45; margin: 0; }
  .head { text-align: center; margin-bottom: 14px; }
  .logo { height: 64px; width: auto; object-fit: contain; display: block; margin: 0 auto 6px; }
  .school { font-size: 22pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
  .address { font-size: 11pt; margin-top: 2px; }
  .title { font-size: 14pt; font-weight: 700; text-transform: uppercase; margin-top: 8px; }
  .meta { font-size: 13.5pt; margin: 10px 0; text-transform: uppercase; }
  .meta b { font-weight: 700; }
  .name { display: flex; align-items: flex-end; gap: 4px; }
  .dots { flex: 1; border-bottom: 2px dotted #000; height: 1em; }
  .general { margin: 12px 0 4px; font-style: italic; }
  .section { margin-top: 16px; }
  .sec-title { text-align: center; font-weight: 700; text-decoration: underline; margin: 10px 0 4px; }
  .sec-ins { font-weight: 700; margin: 6px 0 8px; }
  .sec-ins.centre { text-align: center; }
  .list { margin: 0; padding-left: 28px; }
  .list li { margin: 3px 0 5px; page-break-inside: avoid; }
  .opt { white-space: normal; margin-right: 6px; }
  .marks { font-size: 11pt; color: #333; }
  .ans { font-size: 11.5pt; color: #0b5d1e; margin-top: 2px; }
</style>
</head>
<body>
  ${header}
  ${objHtml}
  ${theoryHtml}
</body>
</html>`;
}

/** File name like "Civic Education - Primary Two - Second Term Examination". */
export function examPaperFileName(paper: Pick<ExamPaperPrintData, 'subjectName' | 'className' | 'title'>, variant: ExamPaperPrintVariant = 'QUESTIONS') {
  const base = [paper.subjectName, paper.className, paper.title].filter(Boolean).join(' - ');
  const clean = base.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  return variant === 'ANSWER_KEY' ? `${clean} - Answer Key` : clean;
}
