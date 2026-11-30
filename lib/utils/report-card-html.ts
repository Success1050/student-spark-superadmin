export interface ReportCardComponentConfig {
  key: string;
  label: string;
  maxScore: number;
  role?: "CA" | "EXAM";
  isOptional?: boolean;
}

export interface ReportCardGradeBand {
  min: number;
  max: number;
  grade: string;
  point: number;
  remark?: string;
}

export interface ReportCardTraitCategory {
  key: string;
  title: string;
  items: Array<{ key: string; label: string }>;
}

export interface StudentReportCardPayload {
  school: {
    id?: string;
    name: string;
    institutionType?: string;
    isTertiary?: boolean;
    logoUrl?: string | null;
    primaryColor?: string | null;
    address?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
  };
  schoolClass: {
    id?: string;
    name: string;
    levelCode?: string | null;
    departmentName?: string | null;
    totalStudents?: number;
    classAverage?: number;
  };
  term: {
    id?: string;
    name: string;
    sessionName: string;
  };
  gpaScaleMax: number;
  assessmentConfig?: {
    caMode?: "DIRECT_SUM" | "CA_POOL_SCALED" | string;
    caWeightTotal?: number;
    examWeightTotal?: number;
    components?: ReportCardComponentConfig[];
    gradeScale?: ReportCardGradeBand[];
    traitsConfig?: {
      enabled?: boolean;
      scaleMode?: "1_TO_5" | "A_TO_E";
      categories?: ReportCardTraitCategory[];
    };
    reportCardMeta?: {
      daysSchoolOpened?: number | null;
      vacationDate?: string | null;
      resumptionDate?: string | null;
      showPerformanceChart?: boolean;
      showLogoWatermark?: boolean;
    };
  };
  traitRatings?: {
    ratings?: Record<string, string>;
    daysPresent?: number | null;
    daysLate?: number | null;
    daysAbsent?: number | null;
    daysExcused?: number | null;
    attendanceAuto?: {
      present: number;
      late: number;
      absent: number;
      excused: number;
      totalMarkedDays: number;
    };
  };
  student: {
    studentId?: string;
    fullName: string;
    email?: string | null;
    avatarUrl?: string | null;
    matricOrAdmissionNo?: string | null;
    loginId?: string | null;
    studentCode?: string | null;
    level?: string | null;
  };
  summary: {
    totalScore: number;
    overallAverage: number;
    overallPosition?: number | null;
    overallOrdinal?: string | null;
    gpa: number;
    cgpa: number;
    termUnits?: number;
    standing?: string;
    attendancePercent: number;
    teacherRemark?: string | null;
    principalRemark?: string | null;
    published?: boolean;
  };
  subjectGrades: Array<{
    subjectId?: string;
    courseCode?: string;
    name: string;
    creditUnits?: number;
    scoresJson?: Record<string, any> | null;
    totalScore?: number | null;
    classAverage?: number | null;
    letterGrade?: string | null;
    gradePoint?: number | null;
    subjectOrdinal?: string | null;
    teacherComment?: string | null;
    isRecorded?: boolean;
  }>;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getGradeColor(grade: string): string {
  const g = grade.trim().toUpperCase();
  if (g.startsWith("A")) return "#047857";
  if (g.startsWith("B")) return "#1D4ED8";
  if (g.startsWith("C")) return "#B45309";
  if (g.startsWith("D") || g.startsWith("E")) return "#C2410C";
  return "#B91C1C";
}

function resolveBand(
  score: number,
  scale: ReportCardGradeBand[],
): ReportCardGradeBand | null {
  if (!scale || scale.length === 0) return null;
  const sorted = [...scale].sort((a, b) => Number(b.min) - Number(a.min));
  return (
    sorted.find((b) => score >= Number(b.min)) ??
    sorted[sorted.length - 1] ??
    null
  );
}

function inferRole(c: ReportCardComponentConfig): "CA" | "EXAM" {
  if (c.role === "CA" || c.role === "EXAM") return c.role;
  return `${c.key} ${c.label}`.toLowerCase().includes("exam") ? "EXAM" : "CA";
}

function formatNum(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  const n = Number(val);
  if (!Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function getReportSheetHeading(institutionType?: string): string {
  const t = String(institutionType || "").toUpperCase();
  if (t.includes("CRECHE")) return "CRECHE & EARLY YEARS REPORT SHEET";
  if (t.includes("NURSERY")) return "NURSERY / PRE-PRIMARY REPORT SHEET";
  if (t.includes("PRIMARY")) return "PRIMARY SCHOOL TERMINAL REPORT SHEET";
  if (t.includes("JUNIOR")) return "JUNIOR SECONDARY SCHOOL REPORT SHEET";
  if (t.includes("SENIOR") || t.includes("SECONDARY")) {
    return "SECONDARY SCHOOL TERMINAL REPORT SHEET";
  }
  return "TERMINAL ACADEMIC REPORT SHEET";
}

function renderTraitsSectionHtml(
  categories: ReportCardTraitCategory[],
  scaleMode: "1_TO_5" | "A_TO_E",
  ratings: Record<string, string>,
  accent: string,
): string {
  if (!categories || categories.length === 0) return "";

  const ticks =
    scaleMode === "A_TO_E"
      ? ["A", "B", "C", "D", "E"]
      : ["5", "4", "3", "2", "1"];

  const boxes = categories.map((cat) => {
    if (scaleMode === "A_TO_E") {
      const rows = (cat.items || [])
        .map((item) => {
          const val = ratings[item.key] || "—";
          return `
            <tr>
              <td class="trait-lbl">${escapeHtml(item.label)}</td>
              <td class="trait-grade">${escapeHtml(val)}</td>
            </tr>`;
        })
        .join("");

      return `
        <div class="trait-box">
          <table class="trait-table">
            <thead>
              <tr>
                <th style="background:${escapeHtml(accent)};color:#fff;text-align:left;">${escapeHtml(cat.title)}</th>
                <th style="background:${escapeHtml(accent)};color:#fff;text-align:center;width:54px;">GRADE</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }

    const headerTicks = ticks
      .map(
        (t) =>
          `<th style="background:${escapeHtml(accent)};color:#fff;text-align:center;width:24px;">${t}</th>`,
      )
      .join("");

    const rows = (cat.items || [])
      .map((item) => {
        const selected = String(ratings[item.key] || "");
        const cells = ticks
          .map(
            (t) =>
              `<td class="trait-tick">${selected === t ? `<span style="color:${escapeHtml(accent)};font-weight:900;">&#10003;</span>` : ""}</td>`,
          )
          .join("");
        return `
          <tr>
            <td class="trait-lbl">${escapeHtml(item.label)}</td>
            ${cells}
          </tr>`;
      })
      .join("");

    return `
      <div class="trait-box">
        <table class="trait-table">
          <thead>
            <tr>
              <th style="background:${escapeHtml(accent)};color:#fff;text-align:left;">${escapeHtml(cat.title)}</th>
              ${headerTicks}
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  });

  const rowsHtml: string[] = [];
  for (let i = 0; i < boxes.length; i += 2) {
    rowsHtml.push(`
      <div class="traits-row">
        ${boxes[i]}
        ${boxes[i + 1] ? boxes[i + 1] : '<div class="trait-box" style="border:none;"></div>'}
      </div>`);
  }

  const keyNote =
    scaleMode === "1_TO_5"
      ? `<div class="trait-key"><strong>Rating Key:</strong> 5 = Excellent &bull; 4 = Very Good &bull; 3 = Satisfactory &bull; 2 = Fair &bull; 1 = Needs Improvement</div>`
      : `<div class="trait-key"><strong>Co-Scholastic Key:</strong> A = Outstanding &bull; B = Very Good &bull; C = Good &bull; D = Fair &bull; E = Needs Improvement</div>`;

  return `
    <div class="traits-section">
      ${rowsHtml.join("")}
      ${keyNote}
    </div>`;
}

function renderPerformanceSvgHtml(
  subjectGrades: StudentReportCardPayload["subjectGrades"],
  accent: string,
): string {
  if (!subjectGrades || subjectGrades.length === 0) return "";

  const chartSubjects = subjectGrades
    .filter(
      (s) =>
        s.isRecorded !== false &&
        s.totalScore !== null &&
        s.totalScore !== undefined,
    )
    .slice(0, 16);

  if (chartSubjects.length === 0) return "";

  const svgW = 680;
  const svgH = 165;
  const padLeft = 32;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 42;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const groupW = plotW / chartSubjects.length;
  const barW = Math.min(14, Math.max(5, groupW * 0.28));

  const gridLines = [0, 25, 50, 75, 100]
    .map((tick) => {
      const y = padTop + plotH - (tick / 100) * plotH;
      return `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${svgW - padRight}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-width="1" />
        <text x="${padLeft - 5}" y="${(y + 3).toFixed(1)}" font-size="8" fill="#64748B" text-anchor="end">${tick}</text>`;
    })
    .join("");

  const bars = chartSubjects
    .map((sg, idx) => {
      const score = Math.max(0, Math.min(100, Number(sg.totalScore || 0)));
      const clsAvg = Math.max(
        0,
        Math.min(100, Number(sg.classAverage ?? score)),
      );
      const centerX = padLeft + idx * groupW + groupW / 2;

      const avgH = (clsAvg / 100) * plotH;
      const avgY = padTop + plotH - avgH;
      const stuH = (score / 100) * plotH;
      const stuY = padTop + plotH - stuH;

      const labelRaw = sg.courseCode || sg.name.slice(0, 6).toUpperCase();
      const shortLabel = escapeHtml(
        labelRaw.length > 8 ? labelRaw.slice(0, 8) : labelRaw,
      );

      return `
        <rect x="${(centerX - barW - 1).toFixed(1)}" y="${avgY.toFixed(1)}" width="${barW.toFixed(1)}" height="${avgH.toFixed(1)}" fill="#0F172A" rx="1.5" />
        <rect x="${(centerX + 1).toFixed(1)}" y="${stuY.toFixed(1)}" width="${barW.toFixed(1)}" height="${stuH.toFixed(1)}" fill="${escapeHtml(accent)}" rx="1.5" />
        <text x="${centerX.toFixed(1)}" y="${(padTop + plotH + 12).toFixed(1)}" font-size="7.5" font-weight="700" fill="#334155" text-anchor="middle" transform="rotate(-28 ${centerX.toFixed(1)} ${(padTop + plotH + 12).toFixed(1)})">${shortLabel}</text>`;
    })
    .join("");

  return `
    <div class="chart-box">
      <div class="chart-head">
        <div class="chart-title">PERFORMANCE ANALYSIS</div>
        <div class="chart-legend">
          <span class="leg-item"><span class="leg-swatch" style="background:#0F172A;"></span> Class Average</span>
          <span class="leg-item"><span class="leg-swatch" style="background:${escapeHtml(accent)};"></span> Student Score (%)</span>
        </div>
      </div>
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="145" xmlns="http://www.w3.org/2000/svg">
        ${gridLines}
        <line x1="${padLeft}" y1="${padTop + plotH}" x2="${svgW - padRight}" y2="${padTop + plotH}" stroke="#94A3B8" stroke-width="1" />
        ${bars}
      </svg>
    </div>`;
}

function buildPrimarySecondaryReportHtml(data: StudentReportCardPayload): string {
  const accent = data.school.primaryColor || "#1E3A8A";
  const cfg = data.assessmentConfig;
  const meta = cfg?.reportCardMeta;
  const traitsCfg = cfg?.traitsConfig;

  const components: ReportCardComponentConfig[] =
    cfg?.components && cfg.components.length > 0
      ? cfg.components
      : [
          { key: "ca1", label: "C.A I", maxScore: 20, role: "CA" },
          { key: "ca2", label: "C.A II", maxScore: 20, role: "CA" },
          { key: "exam", label: "EXAM", maxScore: 60, role: "EXAM" },
        ];

  const caComponents = components.filter((c) => inferRole(c) === "CA");
  const examComponents = components.filter((c) => inferRole(c) === "EXAM");
  const caWeightTotal =
    cfg?.caWeightTotal ??
    caComponents.reduce((s, c) => s + (Number(c.maxScore) || 0), 0);
  const examWeightTotal =
    cfg?.examWeightTotal ??
    examComponents.reduce((s, c) => s + (Number(c.maxScore) || 0), 0);

  const showTotalCaCol = caComponents.length > 1;
  const gradeScale = cfg?.gradeScale || [
    { min: 70, max: 100, grade: "A", point: 5, remark: "Excellent" },
    { min: 60, max: 69.99, grade: "B", point: 4, remark: "Very Good" },
    { min: 50, max: 59.99, grade: "C", point: 3, remark: "Good" },
    { min: 45, max: 49.99, grade: "D", point: 2, remark: "Pass" },
    { min: 40, max: 44.99, grade: "E", point: 1, remark: "Fair" },
    { min: 0, max: 39.99, grade: "F", point: 0, remark: "Fail" },
  ];

  const avgNum = Number(data.summary?.overallAverage ?? 0);
  const finalBand = resolveBand(avgNum, gradeScale);
  const finalGradeText = finalBand
    ? `${finalBand.grade}${finalBand.remark ? ` (${finalBand.remark})` : ""}`
    : "—";

  const caHeadersHtml = caComponents
    .map(
      (c) =>
        `<th style="text-align:center;">${escapeHtml(c.label)}<br><span style="font-weight:500;font-size:9px;">(${c.maxScore})</span></th>`,
    )
    .join("");
  const totalCaHeaderHtml = showTotalCaCol
    ? `<th style="text-align:center;">TOTAL C.A<br><span style="font-weight:500;font-size:9px;">(${caWeightTotal})</span></th>`
    : "";
  const examHeadersHtml =
    examComponents.length > 0
      ? examComponents
          .map(
            (e, i) =>
              `<th style="text-align:center;">${escapeHtml(e.label)}<br><span style="font-weight:500;font-size:9px;">(${i === 0 && cfg?.caMode === "CA_POOL_SCALED" ? examWeightTotal : e.maxScore})</span></th>`,
          )
          .join("")
      : `<th style="text-align:center;">EXAM<br><span style="font-weight:500;font-size:9px;">(${examWeightTotal})</span></th>`;

  const totalColsCount =
    2 +
    caComponents.length +
    (showTotalCaCol ? 1 : 0) +
    Math.max(1, examComponents.length) +
    4;

  const subjectRowsHtml = (data.subjectGrades || [])
    .map((sg, idx) => {
      const scores =
        sg.scoresJson && typeof sg.scoresJson === "object" ? sg.scoresJson : {};

      const caCellsHtml = caComponents
        .map((c) => `<td style="text-align:center;">${formatNum(scores[c.key])}</td>`)
        .join("");

      let totalCaCellHtml = "";
      if (showTotalCaCol) {
        let rawSum = 0;
        let rawMax = 0;
        let anyEntered = false;
        for (const c of caComponents) {
          const val = scores[c.key];
          if (val !== undefined && val !== null && val !== "") {
            anyEntered = true;
            rawSum += Number(val) || 0;
            rawMax += Math.max(0, Number(c.maxScore) || 0);
          }
        }
        const computedCa = !anyEntered
          ? null
          : cfg?.caMode === "CA_POOL_SCALED" && rawMax > 0
            ? Math.round((rawSum / rawMax) * caWeightTotal * 10) / 10
            : Math.round(rawSum * 10) / 10;
        totalCaCellHtml = `<td style="text-align:center;font-weight:700;">${formatNum(computedCa)}</td>`;
      }

      const examCellsHtml =
        examComponents.length > 0
          ? examComponents
              .map(
                (e) =>
                  `<td style="text-align:center;">${formatNum(scores[e.key])}</td>`,
              )
              .join("")
          : `<td style="text-align:center;">—</td>`;

      const isRecorded =
        sg.isRecorded !== false &&
        sg.totalScore !== null &&
        sg.totalScore !== undefined;

      const bandForSubject = isRecorded
        ? resolveBand(Number(sg.totalScore || 0), gradeScale)
        : null;
      const remarkText = !isRecorded
        ? sg.teacherComment || "Not Yet Recorded"
        : sg.teacherComment || bandForSubject?.remark || "Satisfactory";
      const gradeColor = isRecorded
        ? getGradeColor(sg.letterGrade || "F")
        : "#64748B";

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="font-weight:700;">${escapeHtml(sg.name)}</td>
          ${caCellsHtml}
          ${totalCaCellHtml}
          ${examCellsHtml}
          <td style="text-align:center;font-weight:800;">${isRecorded ? formatNum(sg.totalScore) : "—"}</td>
          <td style="text-align:center;font-weight:900;color:${gradeColor};">${isRecorded ? escapeHtml(sg.letterGrade || "—") : "—"}</td>
          <td style="text-align:center;">${isRecorded ? escapeHtml(sg.subjectOrdinal || "—") : "—"}</td>
          <td style="${!isRecorded ? "color:#64748B;font-style:italic;" : ""}">${escapeHtml(remarkText)}</td>
        </tr>`;
    })
    .join("");

  const scaleSummaryHtml = [...gradeScale]
    .sort((a, b) => Number(b.min) - Number(a.min))
    .map(
      (b) =>
        `<strong>${escapeHtml(b.grade)}</strong> = ${Math.round(Number(b.min))}–${Math.round(Number(b.max))}`,
    )
    .join(", &nbsp;");

  const traitsHtml =
    traitsCfg?.enabled !== false && (traitsCfg?.categories?.length ?? 0) > 0
      ? renderTraitsSectionHtml(
          traitsCfg!.categories!,
          traitsCfg!.scaleMode || "1_TO_5",
          data.traitRatings?.ratings || {},
          accent,
        )
      : "";

  const chartHtml =
    meta?.showPerformanceChart !== false
      ? renderPerformanceSvgHtml(data.subjectGrades, accent)
      : "";

  const watermarkHtml =
    meta?.showLogoWatermark !== false
      ? data.school.logoUrl
        ? `<div class="watermark"><img src="${escapeHtml(data.school.logoUrl)}" alt="" /></div>`
        : `<div class="watermark watermark-text">${escapeHtml(data.school.name)}</div>`
      : "";

  const logoBadgeHtml = data.school.logoUrl
    ? `<img src="${escapeHtml(data.school.logoUrl)}" class="school-logo" alt="" />`
    : `<div class="school-crest">${escapeHtml(data.school.name.slice(0, 2).toUpperCase())}</div>`;

  const generatedOn = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const sheetTitle = getReportSheetHeading(data.school.institutionType);
  const primaryId = data.student.matricOrAdmissionNo?.trim() || "";
  const fallbackId =
    data.student.loginId?.trim() || data.student.studentCode?.trim() || "";
  const studentUniqueId = primaryId || fallbackId || "—";
  const secondaryUniqueId =
    fallbackId && fallbackId !== studentUniqueId ? fallbackId : null;

  const daysOpenedStr =
    meta?.daysSchoolOpened !== null && meta?.daysSchoolOpened !== undefined
      ? String(meta.daysSchoolOpened)
      : "—";
  const daysPresentVal =
    data.traitRatings?.daysPresent ??
    data.traitRatings?.attendanceAuto?.present ??
    null;
  const daysLateVal =
    data.traitRatings?.daysLate ??
    data.traitRatings?.attendanceAuto?.late ??
    0;
  const daysAbsentVal =
    data.traitRatings?.daysAbsent ??
    data.traitRatings?.attendanceAuto?.absent ??
    0;
  const daysExcusedVal =
    data.traitRatings?.daysExcused ??
    data.traitRatings?.attendanceAuto?.excused ??
    0;
  const daysPresentStr =
    daysPresentVal !== null && daysPresentVal !== undefined
      ? String(daysPresentVal)
      : `${data.summary.attendancePercent ?? 0}%`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(data.student.fullName)} - ${escapeHtml(data.term.name)} Report Card</title>
  <style>
    @page { size: A4; margin: 16px 20px; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      position: relative;
      font-family: Helvetica, Arial, sans-serif;
      color: #0F172A;
      background: #FFFFFF;
      font-size: 10.5px;
      line-height: 1.32;
      margin: 0;
      padding: 8px 10px;
    }
    .watermark {
      position: fixed;
      top: 32%;
      left: 15%;
      width: 70%;
      text-align: center;
      opacity: 0.065;
      z-index: 0;
      pointer-events: none;
    }
    .watermark img { max-width: 310px; max-height: 310px; object-fit: contain; }
    .watermark-text {
      font-size: 38px;
      font-weight: 900;
      text-transform: uppercase;
      color: ${escapeHtml(accent)};
      transform: rotate(-22deg);
      letter-spacing: 3px;
    }
    .sheet-content { position: relative; z-index: 1; }
    .top-header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin-bottom: 8px;
    }
    .school-logo { width: 58px; height: 58px; object-fit: contain; border-radius: 50%; border: 1.5px solid ${escapeHtml(accent)}; }
    .school-crest {
      width: 54px;
      height: 54px;
      border-radius: 50%;
      background: ${escapeHtml(accent)};
      color: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      font-weight: 900;
      flex-shrink: 0;
    }
    .title-block { text-align: center; flex: 1; }
    .school-name { font-size: 18px; font-weight: 900; text-transform: uppercase; color: ${escapeHtml(accent)}; margin: 0; letter-spacing: 0.4px; }
    .school-addr { font-size: 9.5px; color: #475569; margin-top: 2px; }
    .sheet-banner {
      background: #F1F5F9;
      border: 1px solid #94A3B8;
      text-align: center;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.5px;
      margin-bottom: 8px;
    }
    .meta-box {
      border: 1.5px solid #0F172A;
      padding: 7px 10px;
      margin-bottom: 8px;
      background: rgba(255,255,255,0.86);
    }
    .meta-table { width: 100%; border-collapse: collapse; }
    .meta-table td {
      padding: 2.5px 6px 2.5px 0;
      font-size: 10px;
      border: none;
    }
    .meta-lbl { font-weight: 800; color: #334155; }
    .meta-val { font-weight: 700; color: #0F172A; border-bottom: 1px dotted #94A3B8; }
    table.scores-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 7px;
      background: rgba(255,255,255,0.9);
    }
    table.scores-table th {
      background: ${escapeHtml(accent)};
      color: #FFFFFF;
      border: 1px solid #1E293B;
      padding: 5px 4px;
      font-size: 9.5px;
      text-align: left;
    }
    table.scores-table td {
      border: 1px solid #475569;
      padding: 4px 5px;
      font-size: 10px;
    }
    table.scores-table tr:nth-child(even) td { background: rgba(248, 250, 252, 0.72); }
    .grading-bar {
      border: 1.5px solid #0F172A;
      padding: 4px 8px;
      font-size: 9.5px;
      margin-bottom: 8px;
      background: #F8FAFC;
    }
    .traits-section { margin-bottom: 8px; }
    .traits-row { display: flex; gap: 10px; margin-bottom: 6px; }
    .trait-box { flex: 1; }
    table.trait-table { width: 100%; border-collapse: collapse; background: rgba(255,255,255,0.92); }
    table.trait-table th, table.trait-table td {
      border: 1px solid #334155;
      padding: 3px 5px;
      font-size: 9.5px;
    }
    .trait-lbl { font-weight: 600; color: #0F172A; }
    .trait-tick { text-align: center; font-size: 11px; }
    .trait-grade { text-align: center; font-weight: 800; color: #0F172A; }
    .trait-key { font-size: 8.5px; color: #475569; text-align: center; margin-top: 2px; }
    .chart-box {
      border: 1px solid #94A3B8;
      padding: 6px 8px 4px 8px;
      margin-bottom: 8px;
      background: rgba(255,255,255,0.92);
    }
    .chart-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
    .chart-title { font-size: 9.5px; font-weight: 900; letter-spacing: 0.4px; }
    .chart-legend { display: flex; gap: 12px; font-size: 8.5px; font-weight: 700; }
    .leg-item { display: inline-flex; align-items: center; gap: 4px; }
    .leg-swatch { display: inline-block; width: 12px; height: 7px; border-radius: 1px; }
    .comments-box {
      border: 1px solid #334155;
      padding: 6px 10px;
      margin-bottom: 8px;
      background: rgba(255,255,255,0.9);
    }
    .comment-line { margin-bottom: 5px; font-size: 10px; }
    .comment-line strong { color: #0F172A; }
    .sig-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px;
      margin-top: 10px;
      padding-top: 4px;
    }
    .sig-col { flex: 1; text-align: center; font-size: 9.5px; }
    .sig-line { border-top: 1px solid #0F172A; padding-top: 3px; font-weight: 800; }
    .seal-badge {
      width: 48px;
      height: 48px;
      margin: 0 auto 3px auto;
      border-radius: 50%;
      border: 2px dashed ${escapeHtml(accent)};
      color: ${escapeHtml(accent)};
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 7px;
      font-weight: 900;
      text-transform: uppercase;
    }
    .foot-note {
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      color: #64748B;
      margin-top: 6px;
    }
  </style>
</head>
<body>
  ${watermarkHtml}
  <div class="sheet-content">
    <div class="top-header">
      ${logoBadgeHtml}
      <div class="title-block">
        <h1 class="school-name">${escapeHtml(data.school.name)}</h1>
        <div class="school-addr">${escapeHtml(data.school.address || data.school.contactEmail || "Excellence in Character & Learning")}${data.school.contactPhone ? ` • ${escapeHtml(data.school.contactPhone)}` : ""}</div>
      </div>
    </div>

    <div class="sheet-banner">${escapeHtml(data.term.name.toUpperCase())} ${escapeHtml(data.term.sessionName)} • ${escapeHtml(sheetTitle)}</div>

    <div class="meta-box">
      <table class="meta-table">
        <tr>
          <td class="meta-lbl">NAME:</td>
          <td class="meta-val" colspan="2">${escapeHtml(data.student.fullName)}</td>
          <td class="meta-lbl">STUDENT UNIQUE ID:</td>
          <td class="meta-val">${escapeHtml(studentUniqueId)}${secondaryUniqueId ? ` <span style="font-weight:600;color:#475569;">(${escapeHtml(secondaryUniqueId)})</span>` : ""}</td>
          <td class="meta-lbl">NO. IN CLASS:</td>
          <td class="meta-val">${data.schoolClass.totalStudents || "—"}</td>
        </tr>
        <tr>
          <td class="meta-lbl">CLASS:</td>
          <td class="meta-val">${escapeHtml(data.schoolClass.name)}</td>
          <td class="meta-lbl">DAYS OPENED:</td>
          <td class="meta-val">${escapeHtml(daysOpenedStr)}</td>
          <td class="meta-lbl">ATTENDANCE:</td>
          <td class="meta-val" colspan="2">Present: ${escapeHtml(daysPresentStr)} &bull; Late: ${daysLateVal} &bull; Absent: ${daysAbsentVal} &bull; Excused: ${daysExcusedVal}</td>
        </tr>
        <tr>
          <td class="meta-lbl">SESSION:</td>
          <td class="meta-val">${escapeHtml(data.term.sessionName)}</td>
          <td class="meta-lbl">TERM:</td>
          <td class="meta-val">${escapeHtml(data.term.name)}</td>
          <td class="meta-lbl">POSITION:</td>
          <td class="meta-val">${escapeHtml(data.summary.overallOrdinal || "—")}</td>
          <td class="meta-lbl">AVG: <span class="meta-val">${avgNum.toFixed(1)}%</span> &bull; SUBJ: <span class="meta-val">${(data.subjectGrades || []).length}</span></td>
        </tr>
        <tr>
          <td class="meta-lbl">FINAL GRADE:</td>
          <td class="meta-val" colspan="2">${escapeHtml(finalGradeText)}</td>
          <td class="meta-lbl">TOTAL SCORE:</td>
          <td class="meta-val">${Number(data.summary.totalScore ?? 0).toFixed(0)}</td>
          <td class="meta-lbl">VACATES / RESUMES:</td>
          <td class="meta-val">${escapeHtml(meta?.vacationDate || "—")} / ${escapeHtml(meta?.resumptionDate || "—")}</td>
        </tr>
      </table>
    </div>

    <table class="scores-table">
      <thead>
        <tr>
          <th style="text-align:center;width:28px;">S/N</th>
          <th>SUBJECT</th>
          ${caHeadersHtml}
          ${totalCaHeaderHtml}
          ${examHeadersHtml}
          <th style="text-align:center;">TOTAL<br><span style="font-weight:500;font-size:9px;">(100)</span></th>
          <th style="text-align:center;">GRADE</th>
          <th style="text-align:center;">POS</th>
          <th>REMARKS</th>
        </tr>
      </thead>
      <tbody>
        ${subjectRowsHtml || `<tr><td colspan="${totalColsCount}" style="text-align:center;color:#64748B;">No subject scores recorded for this term yet.</td></tr>`}
      </tbody>
    </table>

    <div class="grading-bar">
      <strong>Grading System:</strong> &nbsp; ${scaleSummaryHtml}
    </div>

    ${traitsHtml}

    ${chartHtml}

    <div class="comments-box">
      <div class="comment-line">
        <strong>Class Teacher's Comment:</strong> ${escapeHtml(data.summary.teacherRemark || "Consistent effort observed across subjects this term.")}
      </div>
      <div class="comment-line" style="margin-bottom:0;">
        <strong>Head Teacher's / Principal's Comment:</strong> ${escapeHtml(data.summary.principalRemark || (data.summary.published ? "Result approved for official release." : "Pending final administrative sign-off."))}
      </div>
    </div>

    <div class="sig-row">
      <div class="sig-col">
        <div class="sig-line">Signature of Class Teacher</div>
      </div>
      <div class="sig-col">
        <div class="seal-badge">${escapeHtml(data.summary.published ? "Official" : "Draft")}</div>
        <div style="font-weight:800;font-size:9px;">Institution Seal</div>
      </div>
      <div class="sig-col">
        <div class="sig-line">Signature of Head Teacher / Principal</div>
      </div>
    </div>

    <div class="foot-note">
      <div>Generated via StudentSpark • ${escapeHtml(generatedOn)}</div>
      <div>Attendance: ${data.summary.attendancePercent ?? 0}% • Status: ${data.summary.published ? "OFFICIAL RELEASE" : "DRAFT PREVIEW"}</div>
    </div>
  </div>
</body>
</html>`;
}

function buildTertiaryReportHtml(data: StudentReportCardPayload): string {
  const accent = data.school.primaryColor || "#312E81";
  const docTitle = "OFFICIAL SEMESTER RESULT STATEMENT";
  const generatedOn = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const rowsHtml = (data.subjectGrades || [])
    .map((sg, idx) => {
      const isRecorded =
        sg.isRecorded !== false &&
        sg.totalScore !== null &&
        sg.totalScore !== undefined;
      const score = isRecorded ? Number(sg.totalScore || 0).toFixed(1) : "—";
      const qp = isRecorded
        ? (Number(sg.creditUnits || 1) * Number(sg.gradePoint || 0)).toFixed(2)
        : "—";
      const gradeColor = isRecorded
        ? getGradeColor(sg.letterGrade || "F")
        : "#64748B";

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${escapeHtml(sg.courseCode || "")}</strong></td>
          <td>${escapeHtml(sg.name)}</td>
          <td style="text-align:center;">${sg.creditUnits ?? 0}</td>
          <td style="text-align:center;"><strong>${score}</strong></td>
          <td style="text-align:center;color:${gradeColor};font-weight:800;">${isRecorded ? escapeHtml(sg.letterGrade || "—") : "—"}</td>
          <td style="text-align:center;">${isRecorded ? Number(sg.gradePoint || 0).toFixed(1) : "—"}</td>
          <td style="text-align:center;">${qp}</td>
        </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(data.student.fullName)} - ${escapeHtml(data.term.name)} Statement</title>
  <style>
    @page { size: A4; margin: 24px; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: Helvetica, Arial, sans-serif; color: #0F172A; background: #FFFFFF; font-size: 12px; line-height: 1.45; margin: 0; padding: 12px; }
    .banner { background: ${escapeHtml(accent)}; color: #FFFFFF; padding: 18px 22px; border-radius: 12px; margin-bottom: 14px; }
    .school-name { font-size: 20px; font-weight: 800; letter-spacing: 0.4px; margin: 0; }
    .school-meta { font-size: 11px; opacity: 0.9; margin-top: 3px; }
    .doc-pill { display: inline-block; margin-top: 10px; background: rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 6px; font-size: 10px; font-weight: 800; letter-spacing: 0.8px; }
    .info-card { border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; background: #F8FAFC; }
    .info-grid { display: flex; flex-wrap: wrap; gap: 10px; }
    .info-item { width: 48%; }
    .info-lbl { font-size: 10px; color: #64748B; text-transform: uppercase; font-weight: 700; }
    .info-val { font-size: 13px; font-weight: 700; color: #0F172A; }
    .kpi-grid { display: flex; gap: 10px; margin-bottom: 16px; }
    .kpi { flex: 1; border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px; text-align: center; background: #FFFFFF; }
    .kpi-val { font-size: 16px; font-weight: 900; color: ${escapeHtml(accent)}; }
    .kpi-lbl { font-size: 10px; color: #64748B; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th { background: #1E293B; color: #FFFFFF; padding: 8px 6px; font-size: 11px; text-align: left; }
    td { border-bottom: 1px solid #E2E8F0; padding: 8px 6px; font-size: 11px; }
    tr:nth-child(even) td { background: #F8FAFC; }
    .remarks-box { border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
    .remark-title { font-size: 11px; font-weight: 800; color: #334155; text-transform: uppercase; margin-bottom: 3px; }
    .remark-body { font-size: 12px; color: #0F172A; margin-bottom: 10px; font-style: italic; }
    .footer { display: flex; justify-content: space-between; font-size: 10px; color: #64748B; border-top: 1px dashed #CBD5E1; padding-top: 10px; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="banner">
    <h1 class="school-name">${escapeHtml(data.school.name)}</h1>
    <div class="school-meta">${escapeHtml(data.school.address || data.school.contactEmail || "Academic Excellence Portal")}</div>
    <div class="doc-pill">${docTitle}</div>
  </div>

  <div class="info-card">
    <div class="info-grid">
      <div class="info-item">
        <div class="info-lbl">Student Full Name</div>
        <div class="info-val">${escapeHtml(data.student.fullName)}</div>
      </div>
      <div class="info-item">
        <div class="info-lbl">Student Unique ID / Matric No</div>
        <div class="info-val">${escapeHtml(data.student.matricOrAdmissionNo || data.student.loginId || data.student.studentCode || "—")}${data.student.loginId && data.student.matricOrAdmissionNo && data.student.loginId !== data.student.matricOrAdmissionNo ? ` (${escapeHtml(data.student.loginId)})` : ""}</div>
      </div>
      <div class="info-item">
        <div class="info-lbl">Level / Programme</div>
        <div class="info-val">${escapeHtml(data.schoolClass.name)}${data.schoolClass.departmentName ? ` • ${escapeHtml(data.schoolClass.departmentName)}` : ""}</div>
      </div>
      <div class="info-item">
        <div class="info-lbl">Academic Session & Semester</div>
        <div class="info-val">${escapeHtml(data.term.sessionName)} • ${escapeHtml(data.term.name)}</div>
      </div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="kpi-val">${Number(data.summary.gpa ?? 0).toFixed(2)}</div><div class="kpi-lbl">Semester GPA (/${Number(data.gpaScaleMax ?? 5).toFixed(1)})</div></div>
    <div class="kpi"><div class="kpi-val">${Number(data.summary.cgpa ?? 0).toFixed(2)}</div><div class="kpi-lbl">Cumulative CGPA</div></div>
    <div class="kpi"><div class="kpi-val">${data.summary.termUnits ?? 0}</div><div class="kpi-lbl">Credit Units</div></div>
    <div class="kpi"><div class="kpi-val">${escapeHtml(data.summary.standing || "—")}</div><div class="kpi-lbl">Academic Standing</div></div>
  </div>

  <table>
    <thead>
      <tr><th style="text-align:center;">S/N</th><th>Code</th><th>Course Title</th><th style="text-align:center;">Units</th><th style="text-align:center;">Score</th><th style="text-align:center;">Grade</th><th style="text-align:center;">GP</th><th style="text-align:center;">QP</th></tr>
    </thead>
    <tbody>
      ${rowsHtml || `<tr><td colspan="8" style="text-align:center;color:#64748B;">No subject grades recorded for this period.</td></tr>`}
    </tbody>
  </table>

  <div class="remarks-box">
    <div class="remark-title">Academic Adviser / Lecturer Remark</div>
    <div class="remark-body">${escapeHtml(data.summary.teacherRemark || "Consistent progress observed this period.")}</div>
    <div class="remark-title">Head of Department / Dean Remark</div>
    <div class="remark-body" style="margin-bottom:0;">${escapeHtml(data.summary.principalRemark || (data.summary.published ? "Result approved for release." : "Pending final administrative sign-off."))}</div>
  </div>

  <div class="footer">
    <div>Generated via StudentSpark • ${escapeHtml(generatedOn)}</div>
    <div>Attendance Standing: ${data.summary.attendancePercent ?? 0}% • Status: ${data.summary.published ? "OFFICIAL RELEASE" : "DRAFT PREVIEW"}</div>
  </div>
</body>
</html>`;
}

export function buildReportCardHtml(data: StudentReportCardPayload): string {
  return data.school?.isTertiary
    ? buildTertiaryReportHtml(data)
    : buildPrimarySecondaryReportHtml(data);
}

/**
 * Prints the rendered Official Report Card HTML inside an isolated hidden iframe so
 * the browser prints the exact A4 report sheet rather than the surrounding web UI or modal.
 */
export function printReportCardHtml(html: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  let printed = false;
  const triggerPrint = () => {
    if (printed || !iframe.contentWindow) return;
    printed = true;
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  doc.open();
  doc.write(html);
  doc.close();

  const imgs = Array.from(doc.images || []);
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 120);
  } else {
    let loaded = 0;
    const onDone = () => {
      loaded++;
      if (loaded >= imgs.length) setTimeout(triggerPrint, 100);
    };
    imgs.forEach((img) => {
      if (img.complete) onDone();
      else {
        img.addEventListener("load", onDone, { once: true });
        img.addEventListener("error", onDone, { once: true });
      }
    });
    setTimeout(triggerPrint, 1500);
  }
}
