import { isInternalEmail, realEmail } from "@/lib/utils/display-email";

/**
 * One printable login slip. Normalises both slip shapes the server has used:
 * old `{ initialPassword, matricOrAdmissionNo, staffId, level }` and new
 * `{ temporaryPassword, hasEmail, parentLinkCode }`.
 */
export interface LoginSlip {
  userId?: string | null;
  fullName: string;
  loginId: string;
  temporaryPassword?: string | null;
  schoolName?: string | null;
  schoolCode?: string | null;
  role?: string | null;
  email?: string | null;
  hasEmail?: boolean;
  parentLinkCode?: string | null;
  className?: string | null;
  kind: "student" | "staff";
  /** Import skipped this row because the account already exists: no password to show. */
  alreadyExisted?: boolean;
  /** Server note shown instead of a password (e.g. for `alreadyExisted` slips). */
  notice?: string | null;
}

export const ALREADY_EXISTED_NOTICE =
  "Account already exists. Use Reset Password to issue a new one.";

const STAFF_ROLES = /TEACHER|LECTURER|STAFF|ADMIN|FINANCE|BURSAR|EDUCATOR/i;

/** Passwords the server returns for linked accounts aren't real passwords. */
function cleanPassword(raw: unknown): string | null {
  const pwd = typeof raw === "string" ? raw.trim() : "";
  if (!pwd || /existing|already exists/i.test(pwd)) return null;
  return pwd;
}

export function normalizeLoginSlip(
  raw: any,
  defaults: Partial<LoginSlip> = {},
): LoginSlip {
  const r = raw || {};
  const role = r.role ?? defaults.role ?? null;
  const kind: LoginSlip["kind"] =
    defaults.kind ||
    (r.staffId || (role && STAFF_ROLES.test(String(role)) && !/STUDENT/i.test(String(role)))
      ? "staff"
      : "student");
  const email = realEmail(r.email) || null;
  const alreadyExisted = r.alreadyExisted === true;
  return {
    userId: r.userId ?? defaults.userId ?? null,
    fullName: String(r.fullName || defaults.fullName || "").trim(),
    loginId: String(
      r.loginId || r.matricOrAdmissionNo || r.staffId || defaults.loginId || "",
    ).trim(),
    temporaryPassword: alreadyExisted
      ? null
      : cleanPassword(r.temporaryPassword) ?? cleanPassword(r.initialPassword) ?? null,
    schoolName: r.schoolName ?? defaults.schoolName ?? null,
    schoolCode: r.schoolCode ?? defaults.schoolCode ?? null,
    role,
    email,
    hasEmail:
      typeof r.hasEmail === "boolean" ? r.hasEmail : Boolean(email && !isInternalEmail(email)),
    parentLinkCode: r.parentLinkCode ?? defaults.parentLinkCode ?? null,
    className: r.className ?? r.level ?? defaults.className ?? null,
    kind,
    alreadyExisted,
    notice: alreadyExisted
      ? String(r.message || r.initialPassword || ALREADY_EXISTED_NOTICE)
      : null,
  };
}

/** "AB12CD34" -> "AB12-CD34"; already-dashed codes are left alone. */
export function formatParentCode(code?: string | null): string {
  const clean = (code || "").trim().toUpperCase();
  if (!clean) return "";
  if (clean.includes("-")) return clean;
  if (clean.length === 8) return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  return clean;
}

export const PARENT_CODE_HELP =
  "Parents: get the StudentSpark app → I'm a parent → enter your phone number and this code.";

function esc(raw?: string | null): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Plain text for copying / WhatsApp. */
export function loginSlipText(slip: LoginSlip): string {
  return [
    `StudentSpark login${slip.schoolName ? ` - ${slip.schoolName}` : ""}`,
    `Name: ${slip.fullName}`,
    slip.schoolCode ? `School code: ${slip.schoolCode}` : null,
    `Login ID: ${slip.loginId}`,
    slip.temporaryPassword ? `Temporary password: ${slip.temporaryPassword}` : null,
    slip.temporaryPassword ? "Change your password at first sign-in." : null,
    slip.parentLinkCode ? `Parent code: ${formatParentCode(slip.parentLinkCode)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function whatsappShareUrl(slip: LoginSlip): string {
  return `https://wa.me/?text=${encodeURIComponent(loginSlipText(slip))}`;
}

/**
 * `credentials` slips carry the temporary password (right after create / import / reset).
 * `class` slips are reprints: passwords can't be retrieved later, so only login ID + parent code.
 */
export type SlipPrintMode = "credentials" | "class";

function slipCardHtml(slip: LoginSlip, mode: SlipPrintMode): string {
  const pwdRow =
    mode === "credentials" && slip.temporaryPassword
      ? `<div class="row"><span class="label">Temporary password</span><span class="val">${esc(slip.temporaryPassword)}</span></div>`
      : "";
  const note =
    mode === "credentials" && slip.temporaryPassword
      ? "Change your password at first sign-in."
      : "Forgotten your password? Ask your school admin to reset it.";
  const parentBox =
    slip.kind === "student" && slip.parentLinkCode
      ? `<div class="parent"><div class="pc-label">Parent code</div><div class="pc">${esc(formatParentCode(slip.parentLinkCode))}</div><div class="pc-help">${esc(PARENT_CODE_HELP)}</div></div>`
      : "";
  return `<div class="slip">
  <div class="school">${esc(slip.schoolName || "StudentSpark")}</div>
  <div class="row"><span class="label">Name</span><span class="name">${esc(slip.fullName)}</span></div>
  ${slip.className ? `<div class="row"><span class="label">${slip.kind === "staff" ? "Title" : "Class"}</span><span>${esc(slip.className)}</span></div>` : ""}
  ${slip.schoolCode ? `<div class="row"><span class="label">School code</span><span class="val">${esc(slip.schoolCode)}</span></div>` : ""}
  <div class="row"><span class="label">Login ID</span><span class="val">${esc(slip.loginId)}</span></div>
  ${pwdRow}
  <div class="note">${esc(note)}</div>
  ${parentBox}
</div>`;
}

export function printLoginSlips(
  slips: LoginSlip[],
  opts: { mode?: SlipPrintMode; title?: string } = {},
): boolean {
  if (!slips.length || typeof window === "undefined") return false;
  const mode = opts.mode || "credentials";
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) return false;
  const title = opts.title || "StudentSpark login slips";
  win.document.open();
  win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 16px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .slip { border: 1.5px dashed #64748b; border-radius: 10px; padding: 12px 14px; page-break-inside: avoid; break-inside: avoid; }
  .school { font-weight: 800; font-size: 13px; color: #4338ca; margin-bottom: 6px; text-transform: uppercase; letter-spacing: .03em; }
  .row { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; font-size: 12px; border-bottom: 1px solid #f1f5f9; }
  .label { color: #64748b; font-size: 10px; font-weight: 700; text-transform: uppercase; }
  .name { font-weight: 700; text-align: right; }
  .val { font-family: "Courier New", monospace; font-weight: 700; font-size: 13px; }
  .note { margin-top: 6px; font-size: 10.5px; font-weight: 700; color: #b91c1c; }
  .parent { margin-top: 8px; border: 1.5px solid #059669; border-radius: 8px; padding: 6px 8px; background: #ecfdf5; }
  .pc-label { font-size: 10px; font-weight: 700; color: #047857; text-transform: uppercase; }
  .pc { font-family: "Courier New", monospace; font-size: 16px; font-weight: 800; letter-spacing: .08em; }
  .pc-help { font-size: 10px; color: #065f46; margin-top: 2px; }
  @media print { body { margin: 8mm; } }
</style>
</head>
<body>
<div class="grid">
${slips.map((s) => slipCardHtml(s, mode)).join("\n")}
</div>
<script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(fileName: string, headers: string[], rows: unknown[][]): void {
  const body = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
  // BOM so Excel opens UTF-8 names (e.g. Ọlá, Adébáyọ̀) correctly.
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadLoginSlipsCsv(
  slips: LoginSlip[],
  fileName = "login-slips.csv",
  mode: SlipPrintMode = "credentials",
): void {
  const withPwd = mode === "credentials";
  const anyParentCode = slips.some((s) => s.parentLinkCode);
  const headers = [
    "Full name",
    "Login ID",
    ...(withPwd ? ["Temporary password"] : []),
    "Class / Title",
    "School code",
    ...(anyParentCode ? ["Parent code"] : []),
  ];
  const rows = slips.map((s) => [
    s.fullName,
    s.loginId,
    ...(withPwd ? [s.temporaryPassword || s.notice || ""] : []),
    s.className || "",
    s.schoolCode || "",
    ...(anyParentCode ? [formatParentCode(s.parentLinkCode)] : []),
  ]);
  downloadCsv(fileName, headers, rows);
}
