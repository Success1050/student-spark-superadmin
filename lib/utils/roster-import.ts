import { downloadCsv } from "@/lib/utils/login-slips";

/** Raw rows (first row = header) from a .csv / .xlsx / .xls file. */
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
    blankrows: false,
  });
  return rows.map((r) => (r || []).map((c) => String(c ?? "").trim()));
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
  departmentCode: [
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
  departmentCode?: string;
  gender?: string;
  email?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  age?: string;
}

export interface TeacherImportRow {
  fullName: string;
  staffId?: string;
  email?: string;
  phoneNumber?: string;
  title?: string;
  gender?: string;
  employmentType?: string;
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
  if (rows.length < 2) return null;
  const idx = buildIndex(rows[0], STUDENT_ALIASES);
  if (idx.fullName < 0) return null;
  const out: StudentImportRow[] = [];
  for (const cells of rows.slice(1)) {
    const fullName = pick(cells, idx.fullName);
    if (!fullName) continue;
    const className = pick(cells, idx.className);
    out.push({
      fullName,
      matricOrAdmissionNo: (pick(cells, idx.matricOrAdmissionNo) || "").toUpperCase(),
      className,
      level: className,
      departmentCode: pick(cells, idx.departmentCode),
      gender: pick(cells, idx.gender),
      email: pick(cells, idx.email),
      guardianName: pick(cells, idx.guardianName),
      guardianRelationship: pick(cells, idx.guardianRelationship),
      guardianPhone: pick(cells, idx.guardianPhone),
      guardianEmail: pick(cells, idx.guardianEmail),
      age: pick(cells, idx.age),
    });
  }
  return out;
}

/** Maps a header-row sheet to teacher rows; null if no "full name" column. */
export function mapTeacherSheet(rows: string[][]): TeacherImportRow[] | null {
  if (rows.length < 2) return null;
  const idx = buildIndex(rows[0], TEACHER_ALIASES);
  if (idx.fullName < 0) return null;
  const out: TeacherImportRow[] = [];
  for (const cells of rows.slice(1)) {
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
    });
  }
  return out;
}

export function downloadStudentSample(): void {
  downloadCsv(
    "studentspark-students-sample.csv",
    [
      "fullName",
      "admissionNo",
      "className",
      "departmentName",
      "gender",
      "email (optional)",
      "guardianName",
      "guardianRelationship",
      "guardianPhone",
      "guardianEmail (optional)",
    ],
    [
      [
        "Chiamaka Okafor",
        "SS/2025/014",
        "SS 1A",
        "Science",
        "Female",
        "chiamaka.okafor@gmail.com",
        "Ngozi Okafor",
        "Mother",
        "08031234567",
        "ngozi.okafor@yahoo.com",
      ],
      [
        "Abdulrahman Bello",
        "JSS/2025/015",
        "JSS 2B",
        "",
        "Male",
        "",
        "Musa Bello",
        "Father",
        "08065554321",
        "",
      ],
    ],
  );
}

export function downloadTeacherSample(): void {
  downloadCsv(
    "studentspark-teachers-sample.csv",
    ["fullName", "staffId", "email (optional)", "phoneNumber", "title", "gender", "employmentType"],
    [
      [
        "Adebayo Ogunleye",
        "STF/2025/014",
        "adebayo.ogunleye@gmail.com",
        "08031234567",
        "Mr.",
        "Male",
        "Full-Time",
      ],
      ["Fatima Abubakar", "STF/2025/015", "", "08098765432", "Mrs.", "Female", "Full-Time"],
    ],
  );
}
