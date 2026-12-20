import { webApiClient } from "./web-client";

// ───────────── Daily staff sign-in (teacher attendance) ─────────────

export type StaffDayStatus = "ON_TIME" | "LATE" | "ABSENT" | "NOT_YET" | "NOT_A_SCHOOL_DAY";

export interface StaffTodayStatus {
  date: string;
  signedInAt: string | null;
  signedOutAt: string | null;
  isLate: boolean;
  resumeTime: string | null;
  locationEnabled: boolean;
}

export interface StaffSignInBoard {
  code: string;
  expiresInSeconds: number;
  schoolName: string;
  date: string;
}

export interface StaffDayClass {
  id: string;
  name: string;
  relation: "FORM" | "CLASS" | "SUBJECT";
}

export interface StaffDayRow {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  staffId: string | null;
  signedInAt: string | null;
  signedOutAt: string | null;
  signInMethod: string | null;
  status: StaffDayStatus;
  note: string | null;
  classes: StaffDayClass[];
}

export interface StaffDayReport {
  date: string;
  resumeTime: string | null;
  summary: { total: number; onTime: number; late: number; absent: number; notYet: number };
  staff: StaffDayRow[];
}

export interface StaffRangeRow {
  userId: string;
  fullName: string;
  staffId: string | null;
  date: string;
  signedInAt: string | null;
  signedOutAt: string | null;
  status: StaffDayStatus;
  isLate: boolean;
}

export interface StaffRangeReport {
  from: string;
  to: string;
  rows: StaffRangeRow[];
}

export interface StaffAttendanceSettings {
  resumeTime: string | null;
  lateGraceMinutes: number | null;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number | null;
}

export type UpdateStaffAttendanceSettings = Partial<StaffAttendanceSettings> & {
  clearLocation?: boolean;
};

export const staffAttendanceApi = {
  // Teacher / staff
  myToday: () => webApiClient.get<StaffTodayStatus>("/staff-attendance/me/today"),
  signIn: (code: string) => webApiClient.post<StaffTodayStatus>("/staff-attendance/sign-in", { code }),
  signOut: (code: string) => webApiClient.post<StaffTodayStatus>("/staff-attendance/sign-out", { code }),

  // School admin
  board: () => webApiClient.get<StaffSignInBoard>("/staff-attendance/board"),
  day: (date: string) =>
    webApiClient.get<StaffDayReport>(`/staff-attendance/day?date=${encodeURIComponent(date)}`),
  range: (from: string, to: string) =>
    webApiClient.get<StaffRangeReport>(
      `/staff-attendance/range?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      { timeoutMs: 60_000 },
    ),
  mark: (body: { userId: string; date?: string; signedInAt?: string; note: string }) =>
    webApiClient.post<unknown>("/staff-attendance/mark", body),
  settings: () => webApiClient.get<StaffAttendanceSettings>("/staff-attendance/settings"),
  updateSettings: (body: UpdateStaffAttendanceSettings) =>
    webApiClient.patch<StaffAttendanceSettings>("/staff-attendance/settings", body),
};

// ───────────── Lagos time helpers ─────────────

const LAGOS = "Africa/Lagos";

/** Today's date in Lagos as YYYY-MM-DD. */
export function lagosToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** "7:52 AM" in Lagos time, or "—". */
export function lagosTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: LAGOS });
}

/** "Saturday, 20 December 2026" for a YYYY-MM-DD date. */
export function lagosLongDate(ymd?: string | null): string {
  if (!ymd) return "";
  const d = new Date(`${ymd}T12:00:00+01:00`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: LAGOS,
  });
}

/** ISO instant for a YYYY-MM-DD date + HH:mm time in Lagos (UTC+1, no daylight saving). */
export function lagosDateTimeToIso(ymd: string, hhmm: string): string {
  return new Date(`${ymd}T${hhmm}:00+01:00`).toISOString();
}

/** Shift a YYYY-MM-DD date by whole days. */
export function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const STAFF_STATUS_LABEL: Record<string, string> = {
  ON_TIME: "On time",
  LATE: "Late",
  ABSENT: "Absent",
  NOT_YET: "Not yet",
  NOT_A_SCHOOL_DAY: "No school",
};

export const STAFF_STATUS_TONE: Record<string, "emerald" | "amber" | "rose" | "slate" | "cyan"> = {
  ON_TIME: "emerald",
  LATE: "amber",
  ABSENT: "rose",
  NOT_YET: "slate",
  NOT_A_SCHOOL_DAY: "cyan",
};
