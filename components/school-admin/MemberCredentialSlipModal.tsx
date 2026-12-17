"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, KeyRound, Loader2, MessageCircle, Printer, ShieldAlert } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { UserAvatar } from "@/components/ui/Avatars";
import { realEmail } from "@/lib/utils/display-email";
import {
  formatParentCode,
  loginSlipText,
  normalizeLoginSlip,
  PARENT_CODE_HELP,
  printLoginSlips,
  whatsappShareUrl,
} from "@/lib/utils/login-slips";

export interface MemberCredentialSlipData {
  userId?: string;
  fullName?: string | null;
  schoolCode?: string | null;
  loginId?: string | null;
  matricOrAdmissionNo?: string | null;
  staffId?: string | null;
  email?: string | null;
  title?: string | null;
  level?: string | null;
  className?: string | null;
  initialPassword?: string | null;
  /** New slip shape (same meaning as initialPassword). */
  temporaryPassword?: string | null;
  schoolName?: string | null;
  role?: string | null;
  hasEmail?: boolean;
  parentLinkCode?: string | null;
  avatarUrl?: string | null;
}

export function MemberCredentialSlipModal({
  open,
  onClose,
  slip,
  variant = "student",
  idLabel,
  onResetPassword,
}: {
  open: boolean;
  onClose: () => void;
  slip: MemberCredentialSlipData | null;
  variant?: "student" | "staff";
  idLabel?: string;
  onResetPassword?: (userId: string) => Promise<MemberCredentialSlipData | void>;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopiedKey(null);
      setConfirmReset(false);
      setResetting(false);
    }
  }, [open]);

  if (!slip) return null;

  const resolvedIdLabel =
    idLabel || (variant === "staff" ? "Staff / Login ID" : "Admission / ID No");
  const resolvedTitle =
    variant === "staff" ? "Staff Credential Slip" : "Student Credential Slip";
  const resolvedSubtitle =
    variant === "staff"
      ? "Share securely with the staff member"
      : "Share securely with the student or guardian";

  const loginId =
    slip.loginId ||
    (variant === "staff" ? slip.staffId : slip.matricOrAdmissionNo) ||
    "—";
  const password = slip.temporaryPassword || slip.initialPassword || "";
  const loginEmail = realEmail(slip.email);
  const parentCode = variant === "student" ? formatParentCode(slip.parentLinkCode) : "";
  const normalized = normalizeLoginSlip(
    { ...slip, email: loginEmail, temporaryPassword: password },
    { kind: variant, loginId: loginId === "—" ? "" : loginId },
  );
  const levelOrTitleText =
    variant === "staff"
      ? slip.title || "Educator / Staff"
      : slip.level || slip.className || "Unassigned";

  const copyField = async (key: string, label: string, val?: string | null) => {
    const clean = (val || "").trim();
    if (!clean) return;
    await navigator.clipboard.writeText(clean);
    setCopiedKey(key);
    toast.success(`${label} copied`);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleConfirmReset = async () => {
    if (!onResetPassword || !slip.userId || resetting) return;
    setResetting(true);
    try {
      await onResetPassword(slip.userId);
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  const handlePrintSlip = () => {
    const ok = printLoginSlips([{ ...normalized, className: levelOrTitleText }], {
      mode: normalized.temporaryPassword ? "credentials" : "class",
      title: `${resolvedTitle} · ${slip.fullName || ""}`,
    });
    if (!ok) toast.error("Please allow popups to print the credential slip.");
  };

  const handleCopyAll = async () => {
    const lines = [
      `=== StudentSpark ${resolvedTitle} ===`,
      `Full Name: ${slip.fullName || (variant === "staff" ? "Staff Member" : "Student")}`,
      ...(slip.schoolCode ? [`School Code: ${slip.schoolCode}`] : []),
      `${resolvedIdLabel}: ${loginId}`,
      ...(loginEmail ? [`Email: ${loginEmail}`] : []),
      `${variant === "staff" ? "Role / Title" : "Class / Level"}: ${levelOrTitleText}`,
      ...(password ? [`Temporary Password: ${password}`] : []),
      ...(parentCode ? [`Parent code: ${parentCode}`] : []),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    toast.success("Credential slip copied to clipboard!");
  };

  const fields = [
    { key: "name", label: "Full Name", value: slip.fullName || "—", mono: false },
    ...(slip.schoolCode
      ? [{ key: "schoolCode", label: "School Code", value: slip.schoolCode, mono: true }]
      : []),
    { key: "loginId", label: resolvedIdLabel, value: loginId, mono: true },
    ...(loginEmail ? [{ key: "email", label: "Login Email", value: loginEmail, mono: true }] : []),
    {
      key: "meta",
      label: variant === "staff" ? "Role / Designation" : "Class / Level",
      value: levelOrTitleText,
      mono: false,
    },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={resolvedTitle}
      subtitle={resolvedSubtitle}
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-700/50 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 divide-y divide-indigo-100 dark:divide-indigo-800/50">
          {fields.map((row) => {
            const isCopied = copiedKey === row.key;
            return (
              <div key={row.key} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                <div className="flex items-center gap-3 min-w-0">
                  {row.key === "name" && (
                    <UserAvatar avatarUrl={slip.avatarUrl} name={row.value} size="sm" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {row.label}
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-bold text-slate-900 dark:text-white truncate ${
                        row.mono ? "font-mono text-indigo-700 dark:text-indigo-300" : ""
                      }`}
                    >
                      {row.value}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyField(row.key, row.label, row.value)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                    isCopied
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-300 hover:bg-slate-50"
                  }`}
                >
                  {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {isCopied ? "Copied" : "Copy"}
                </button>
              </div>
            );
          })}

          <div className="pt-3 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Temporary Password
              </p>
              {password ? (
                <span className="mt-1 inline-block rounded-lg bg-indigo-100 dark:bg-indigo-900/60 px-2.5 py-1 font-mono text-sm font-extrabold text-indigo-700 dark:text-indigo-200">
                  {password}
                </span>
              ) : (
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Hidden for security. Passwords can&rsquo;t be shown again, so use &ldquo;Reset Password&rdquo; below only if they forgot it.
                </p>
              )}
            </div>
            {password && (
              <button
                type="button"
                onClick={() => copyField("pwd", "Temporary Password", password)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  copiedKey === "pwd"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-indigo-600 hover:bg-slate-50"
                }`}
              >
                {copiedKey === "pwd" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === "pwd" ? "Copied" : "Copy"}
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] font-semibold text-rose-500">
          * Change your password at first sign-in.
        </p>

        {parentCode && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Parent code
              </p>
              <p className="mt-0.5 font-mono text-base font-extrabold tracking-widest text-slate-900 dark:text-white">
                {parentCode}
              </p>
              <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-200">{PARENT_CODE_HELP}</p>
            </div>
            <button
              type="button"
              onClick={() => copyField("parentCode", "Parent code", parentCode)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              {copiedKey === "parentCode" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedKey === "parentCode" ? "Copied" : "Copy"}
            </button>
          </div>
        )}

        {onResetPassword && slip.userId && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 p-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex w-full items-center justify-center gap-1.5 font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Reset Password
              </button>
            ) : (
              <div className="space-y-2.5">
                <p className="flex items-start gap-2 text-[11.5px] font-medium text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  This gives <strong>{slip.fullName || "this member"}</strong> a NEW temporary password and signs them out of other devices. Their current password will stop working.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleConfirmReset}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {resetting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {resetting ? "Resetting..." : "Confirm Reset"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopyAll}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="h-4 w-4" />
            Copy Full Slip
          </button>
          {normalized.temporaryPassword && (
            <a
              href={whatsappShareUrl(normalized)}
              target="_blank"
              rel="noopener noreferrer"
              title={loginSlipText(normalized)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 py-2.5 font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              Share on WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={handlePrintSlip}
            className="flex-[1.3] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Credential Slip
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
