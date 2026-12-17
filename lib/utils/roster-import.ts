/**
 * Raw rows from a .csv / .xlsx / .xls file. Blank rows are kept so `rows[i]` is always
 * spreadsheet row `i + 1` (row 1 = first sheet row); the mappers use that as `sourceRow`.
 */
export async function readSheetRows(file: File): Promise<string[][]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: true,
  });
  // The used range may not start at row 1 (e.g. leading empty rows); pad so indexes match.
  const startRow = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r : 0;
  const pad: string[][] = Array.from({ length: startRow }, () => []);
  return [...pad, ...rows.map((r) => (r || []).map((c) => String(c ?? "").trim()))];
}

export function isSpreadsheetFile(file: File): boolean {
  return /\.(csv|xlsx|xls)$/i.test(file.name);
}

/** "Email (optional)" -> "email", "Admission No." -> "admissionno". */
function normHeader(h: string): string {
  return (h || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]/g, "");
}

type AliasMap<K extends string> = Record<K, string[]>;

/** Index of the first non-blank row (the header row), or -1. */
function headerRowIndex(rows: string[][]): number {
  return rows.findIndex((r) => r.some((c) => c));
}

function buildIndex<K extends string>(header: string[], aliases: AliasMap<K>) {
  const normed = header.map(normHeader);
  const idx = {} as Record<K, number>;
  (Object.keys(aliases) as K[]).forEach((key) => {
    idx[key] = normed.findIndex((h) => aliases[key].includes(h));
  });
  return idx;
}

const STUDENT_ALIASES = {
  fullName: ["fullname", "name", "studentname", "student", "studentfullname"],
  matricOrAdmissionNo: [
    "admissionno",
    "admissionnumber",
    "admission",
    "admno",
    "matricno",
    "matric",
    "matricnumber",
    "matricoradmissionno",
    "regno",
    "regnumber",
    "studentid",
    "loginid",
    "id",
  ],
  className: ["classname", "class", "classarm", "arm", "level", "grade"],
  departmentName: [
    "departmentname",
    "department",
    "departmentcode",
    "dept",
    "stream",
  ],
  gender: ["gender", "sex"],
  email: ["email", "emailaddress", "studentemail"],
  guardianName: ["guardianname", "parentname", "guardian", "parent", "parentguardianname"],
  guardianRelationship: ["guardianrelationship", "relationship", "relation"],
  guardianPhone: [
    "guardianphone",
    "parentphone",
    "guardianphonenumber",
    "parentphonenumber",
    "phone",
    "phonenumber",
  ],
  guardianEmail: ["guardianemail", "parentemail"],
  age: ["age"],
} satisfies AliasMap<string>;

const TEACHER_ALIASES = {
  fullName: ["fullname", "name", "teachername", "staffname"],
  staffId: ["staffid", "staffno", "staffnumber", "loginid", "id", "employeeid"],
  email: ["email", "emailaddress"],
  phoneNumber: ["phonenumber", "phone", "phoneno", "mobile", "telephone"],
  title: ["title"],
  gender: ["gender", "sex"],
  employmentType: ["employmenttype", "employment", "type"],
} satisfies AliasMap<string>;

export interface StudentImportRow {
  fullName: string;
  matricOrAdmissionNo: string;
  className?: string;
  level?: string;
  departmentName?: string;
  /** Ignored by the server (no gender field on students); kept for the preview only. */
  gender?: string;
  email?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  age?: string;
  /** Spreadsheet row number (header = row 1). Reported back on failed rows. */
  sourceRow?: number;
}

export interface TeacherImportRow {
  fullName: string;
  staffId?: string;
  email?: string;
  phoneNumber?: string;
  title?: string;
  gender?: string;
  employmentType?: string;
  /** Spreadsheet row number (header = row 1). */
  sourceRow?: number;
}

function pick(cells: string[], i: number): string | undefined {
  if (i < 0) return undefined;
  const v = (cells[i] || "").trim();
  return v || undefined;
}

/**
 * Maps a header-row sheet to bulk-import student rows. Returns null when no "full name"
 * column is found (headerless sheets / PDFs fall back to the server-side parser).
 */
export function mapStudentSheet(rows: string[][]): StudentImportRow[] | null {
  const h = headerRowIndex(rows);
  if (h < 0 || rows.length < h + 2) return null;
  const idx = buildIndex(rows[h], STUDENT_ALIASES);
  if (idx.fullName < 0) return null;
  const out: StudentImportRow[] = [];
  for (let i = h + 1; i < rows.length; i++) {
    const cells = rows[i];
    const fullName = pick(cells, idx.fullName);
    if (!fullName) continue;
    const className = pick(cells, idx.className);
    out.push({
      fullName,
      matricOrAdmissionNo: (pick(cells, idx.matricOrAdmissionNo) || "").toUpperCase(),
      className,
      level: className,
      departmentName: pick(cells, idx.departmentName),
      gender: pick(cells, idx.gender),
      email: pick(cells, idx.email),
      guardianName: pick(cells, idx.guardianName),
      guardianRelationship: pick(cells, idx.guardianRelationship),
      guardianPhone: pick(cells, idx.guardianPhone),
      guardianEmail: pick(cells, idx.guardianEmail),
      age: pick(cells, idx.age),
      sourceRow: i + 1,
    });
  }
  return out;
}

/** Maps a header-row sheet to teacher rows; null if no "full name" column. */
export function mapTeacherSheet(rows: string[][]): TeacherImportRow[] | null {
  const h = headerRowIndex(rows);
  if (h < 0 || rows.length < h + 2) return null;
  const idx = buildIndex(rows[h], TEACHER_ALIASES);
  if (idx.fullName < 0) return null;
  const out: TeacherImportRow[] = [];
  for (let i = h + 1; i < rows.length; i++) {
    const cells = rows[i];
    const fullName = pick(cells, idx.fullName);
    if (!fullName) continue;
    out.push({
      fullName,
      staffId: pick(cells, idx.staffId)?.toUpperCase(),
      email: pick(cells, idx.email),
      phoneNumber: pick(cells, idx.phoneNumber),
      title: pick(cells, idx.title),
      gender: pick(cells, idx.gender),
      employmentType: pick(cells, idx.employmentType),
      sourceRow: i + 1,
    });
  }
  return out;
}

export type SampleContext = {
  /** Class names that already exist in the school, listed on the Instructions sheet. */
  classes?: string[];
  /** Department names that already exist in the school. */
  departments?: string[];
};

type SampleColumn = { header: string; width: number; text?: boolean };

/**
 * Builds a real .xlsx (bold header row, phone/ID columns stored as text so leading zeros
 * survive) plus an "Instructions" sheet. CSV can't hold formatting, hence Excel.
 */
async function downloadSampleWorkbook(opts: {
  fileName: string;
  sheetName: string;
  columns: SampleColumn[];
  rows: string[][];
  instructions: string[];
  existing?: { title: string; values: string[] }[];
}): Promise<void> {
  const XLSX = await import("xlsx-js-style");
  const headerStyle = {
    font: { bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "4F46E5" } },
    alignment: { vertical: "center" },
  };

  const aoa: string[][] = [opts.columns.map((c) => c.header), ...opts.rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  opts.columns.forEach((col, ci) => {
    const headRef = XLSX.utils.encode_cell({ r: 0, c: ci });
    if (ws[headRef]) ws[headRef].s = headerStyle;
    if (col.text) {
      // Force text so Excel/Sheets keep "0803..." and "SS/2025/014" as typed.
      for (let r = 1; r <= Math.max(opts.rows.length, 200); r++) {
        const ref = XLSX.utils.encode_cell({ r, c: ci });
        if (ws[ref]) {
          ws[ref].t = "s";
          ws[ref].v = String(ws[ref].v ?? "");
          ws[ref].z = "@";
        } else {
          ws[ref] = { t: "s", v: "", z: "@" };
        }
      }
    }
  });
  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(opts.rows.length, 200), c: opts.columns.length - 1 },
  });
  ws["!cols"] = opts.columns.map((c) => ({ wch: c.width }));

  const infoRows: string[][] = [["How to fill this file"], ...opts.instructions.map((t) => [t])];
  for (const block of opts.existing || []) {
    infoRows.push([""], [block.title]);
    if (block.values.length) block.values.forEach((v) => infoRows.push([v]));
    else infoRows.push(["(none yet — they will be created when you import)"]);
  }
  const info = XLSX.utils.aoa_to_sheet(infoRows);
  info["!cols"] = [{ wch: 110 }];
  infoRows.forEach((row, r) => {
    const isTitle = r === 0 || (opts.existing || []).some((b) => b.title === row[0]);
    const ref = XLSX.utils.encode_cell({ r, c: 0 });
    if (isTitle && info[ref]) info[ref].s = { font: { bold: true, sz: r === 0 ? 14 : 11 } };
    else if (info[ref]) info[ref].s = { alignment: { wrapText: true } };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, opts.sheetName);
  XLSX.utils.book_append_sheet(wb, info, "Instructions");
  XLSX.writeFile(wb, opts.fileName);
}

export async function downloadStudentSample(ctx: SampleContext = {}): Promise<void> {
  await downloadSampleWorkbook({
    fileName: "studentspark-students-sample.xlsx",
    sheetName: "Students",
    columns: [
      { header: "fullName", width: 24 },
      { header: "admissionNo", width: 16, text: true },
      { header: "className", width: 14 },
      { header: "departmentName", width: 16 },
      { header: "email (optional)", width: 28 },
      { header: "guardianName", width: 20 },
      { header: "guardianRelationship", width: 20 },
      { header: "guardianPhone", width: 18, text: true },
      { header: "guardianEmail (optional)", width: 28 },
    ],
    rows: [
      [
        "Chiamaka Okafor",
        "SS/2025/014",
        "SS 1A",
        "Science",
        "chiamaka.okafor@gmail.com",
        "Ngozi Okafor",
        "Mother",
        "08031234567",
        "ngozi.okafor@yahoo.com",
      ],
      ["Abdulrahman Bello", "JSS/2025/015", "JSS 2B", "", "", "Musa Bello", "Father", "08065554321", ""],
    ],
    instructions: [
      "1. One student per row. Delete the two example rows before importing.",
      "2. fullName and admissionNo are required. Everything else is optional.",
      "3. No email? Leave it blank. Students sign in with their admission number and the password on their login slip.",
      "4. className should match a class on your Classes page (spelling matters, e.g. \"JSS 2B\").",
      "   If a class doesn't exist yet, you'll be asked to create it or pick an existing one before anything is imported.",
      "5. guardianPhone: type it as you would dial it, e.g. 08031234567. Parents can later join with this phone and the parent code on the student's slip.",
      "6. Save as .xlsx or .csv, then use Bulk import on the Students page.",
    ],
    existing: [
      { title: "Classes already in your school", values: ctx.classes || [] },
      { title: "Departments already in your school", values: ctx.departments || [] },
    ],
  });
}

export async function downloadTeacherSample(): Promise<void> {
  await downloadSampleWorkbook({
    fileName: "studentspark-teachers-sample.xlsx",
    sheetName: "Teachers",
    columns: [
      { header: "fullName", width: 24 },
      { header: "staffId", width: 16, text: true },
      { header: "email (optional)", width: 28 },
      { header: "phoneNumber", width: 18, text: true },
      { header: "title", width: 8 },
      { header: "gender", width: 10 },
      { header: "employmentType", width: 16 },
    ],
    rows: [
      ["Adebayo Ogunleye", "STF/2025/014", "adebayo.ogunleye@gmail.com", "08031234567", "Mr.", "Male", "Full-Time"],
      ["Fatima Abubakar", "STF/2025/015", "", "08098765432", "Mrs.", "Female", "Full-Time"],
    ],
    instructions: [
      "1. One teacher per row. Delete the two example rows before importing.",
      "2. fullName is required. staffId is used as their login ID (one is generated if blank).",
      "3. No email? Leave it blank. Teachers sign in with their staff ID and the password on their login slip.",
      "4. phoneNumber: type it as you would dial it, e.g. 08031234567.",
      "5. employmentType: Full-Time, Part-Time or Contract.",
      "6. Assign classes and subjects after importing, from each teacher's page.",
    ],
  });
}
