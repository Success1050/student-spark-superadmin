/**
 * Printable class broadsheet (A4 landscape) with the school logo, class,
 * session and term. Opened with printReportCardHtml so the user can
 * "Save as PDF" from the print dialog.
 */

export interface BroadsheetPdfInput {
  school: { name: string; logoUrl?: string | null; address?: string | null };
  className: string;
  sessionName?: string | null;
  termName?: string | null;
  isTertiary: boolean;
  subjects: Array<{ id: string; courseCode?: string | null; name?: string | null }>;
  students: Array<{
    overallOrdinal?: string | null;
    overallPosition?: number | null;
    fullName: string;
    matricOrAdmissionNo?: string | null;
    subjectScores?: Record<string, { totalScore?: number | null; letterGrade?: string | null } | undefined>;
    totalScore?: number | null;
    overallAverage?: number | null;
    gpa?: number | null;
    standing?: string | null;
    published?: boolean;
  }>;
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function broadsheetPeriodLabel(sessionName?: string | null, termName?: string | null): string {
  const parts = [sessionName ? `${sessionName} Session` : "", termName || ""].filter(Boolean);
  return parts.join(" · ");
}

export function buildBroadsheetHtml(input: BroadsheetPdfInput): string {
  const period = broadsheetPeriodLabel(input.sessionName, input.termName);
  const termWord = input.isTertiary ? "Semester" : "Term";
  const printedOn = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const headCells = [
    "Pos",
    "Student",
    "ID",
    ...input.subjects.map((s) => esc(s.courseCode || s.name || "Subject")),
    "Total",
    "Avg (%)",
    ...(input.isTertiary ? ["GPA"] : []),
    "Standing",
  ]
    .map((h) => `<th>${h}</th>`)
    .join("");

  const bodyRows = input.students
    .map((st) => {
      const subjectCells = input.subjects
        .map((sub) => {
          const sc = st.subjectScores?.[sub.id];
          return `<td class="c">${
            sc && sc.totalScore !== null && sc.totalScore !== undefined
              ? `${esc(sc.totalScore)} <span class="g">(${esc(sc.letterGrade || "")})</span>`
              : "—"
          }</td>`;
        })
        .join("");
      return `<tr>
        <td class="c b">${esc(st.overallOrdinal || st.overallPosition || "—")}</td>
        <td class="b">${esc(st.fullName)}</td>
        <td class="m">${esc(st.matricOrAdmissionNo || "—")}</td>
        ${subjectCells}
        <td class="c b">${esc(st.totalScore ?? "—")}</td>
        <td class="c b">${esc(st.overallAverage ?? "—")}</td>
        ${input.isTertiary ? `<td class="c">${esc(st.gpa ?? "—")}</td>` : ""}
        <td>${esc(st.standing || "—")}</td>
      </tr>`;
    })
    .join("");

  const logo = input.school.logoUrl
    ? `<img class="logo" src="${esc(input.school.logoUrl)}" alt="" />`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(input.className)} Broadsheet ${esc(period)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 10px; }
  .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #312e81; padding-bottom: 8px; margin-bottom: 8px; }
  .logo { width: 56px; height: 56px; object-fit: contain; }
  .school { font-size: 18px; font-weight: 800; text-transform: uppercase; }
  .addr { font-size: 10px; color: #475569; margin-top: 2px; }
  .meta { display: flex; flex-wrap: wrap; gap: 18px; margin: 6px 0 10px; font-size: 11px; }
  .meta strong { color: #312e81; }
  .title { font-size: 13px; font-weight: 800; letter-spacing: .5px; color: #312e81; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #eef2ff; color: #312e81; font-size: 9px; text-transform: uppercase; padding: 5px 4px; border: 1px solid #c7d2fe; }
  td { padding: 4px; border: 1px solid #e2e8f0; }
  tr:nth-child(even) td { background: #f8fafc; }
  .c { text-align: center; }
  .b { font-weight: 700; }
  .m { font-family: monospace; font-size: 9px; color: #475569; }
  .g { color: #64748b; font-size: 9px; }
  .foot { margin-top: 10px; display: flex; justify-content: space-between; font-size: 9px; color: #64748b; }
  .sign { margin-top: 26px; display: flex; justify-content: space-between; font-size: 10px; }
  .sign div { border-top: 1px solid #94a3b8; padding-top: 3px; width: 200px; text-align: center; }
</style>
</head>
<body>
  <div class="head">
    ${logo}
    <div>
      <div class="school">${esc(input.school.name)}</div>
      ${input.school.address ? `<div class="addr">${esc(input.school.address)}</div>` : ""}
      <div class="title">CLASS BROADSHEET</div>
    </div>
  </div>
  <div class="meta">
    <span>Class: <strong>${esc(input.className)}</strong></span>
    ${input.sessionName ? `<span>Session: <strong>${esc(input.sessionName)}</strong></span>` : ""}
    ${input.termName ? `<span>${termWord}: <strong>${esc(input.termName)}</strong></span>` : ""}
    <span>Students: <strong>${input.students.length}</strong></span>
  </div>
  <table>
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows || `<tr><td colspan="99" class="c">No students</td></tr>`}</tbody>
  </table>
  <div class="sign"><div>Class Teacher</div><div>Principal / Head Teacher</div></div>
  <div class="foot"><span>Printed on ${esc(printedOn)}</span><span>Generated by StudentSpark</span></div>
</body>
</html>`;
}
