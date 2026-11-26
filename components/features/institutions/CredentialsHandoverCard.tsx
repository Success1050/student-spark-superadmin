"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import type { CredentialsHandoverPack } from "@/lib/types/super-admin";

export function CredentialsHandoverCard({
  pack,
  onDone,
}: {
  pack: CredentialsHandoverPack;
  onDone?: () => void;
}) {
  const [copiedAll, setCopiedAll] = useState(false);

  const buildPlainSummary = () => {
    const lines = [
      `=== StudentSpark Institution Portal Credentials ===`,
      `Institution: ${pack.schoolName}${pack.institutionType ? ` (${pack.institutionType})` : ""}`,
      `Institution Code: ${pack.schoolCode}`,
      ...(pack.tierName ? [`Subscription Plan: ${pack.tierName}`] : []),
      ...(pack.masterSecretKey ? [`Master Secret Key: ${pack.masterSecretKey}`] : []),
      ``,
      `--- Primary School Administrator ---`,
      `Name: ${pack.admin.fullName || "Administrator"}`,
      `Email: ${pack.admin.email}`,
      `Admin Login ID: ${pack.admin.loginId}`,
      ...(pack.admin.temporaryPassword
        ? [`Temporary Password: ${pack.admin.temporaryPassword}`]
        : []),
    ];

    if (pack.financeOfficer) {
      lines.push(
        ``,
        `--- School Bursar / Finance Officer ---`,
        `Name: ${pack.financeOfficer.fullName || "Finance Officer"}`,
        `Email: ${pack.financeOfficer.email}`,
        `Bursar Login ID: ${pack.financeOfficer.loginId}`,
        ...(pack.financeOfficer.temporaryPassword
          ? [`Temporary Password: ${pack.financeOfficer.temporaryPassword}`]
          : []),
      );
    }

    lines.push(
      ``,
      `Instructions: Open StudentSpark app -> Campus Portal -> Sign in using Institution Code + Email/Login ID + Temporary Password.`,
    );
    return lines.join("\n");
  };

  const handleCopyAll = async () => {
    await navigator.clipboard.writeText(buildPlainSummary());
    setCopiedAll(true);
    toast.success("Complete credentials handover pack copied to clipboard!");
    setTimeout(() => setCopiedAll(false), 2500);
  };

  const copyField = async (label: string, val?: string | null) => {
    if (!val) return;
    await navigator.clipboard.writeText(val);
    toast.success(`${label} copied`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
        <MailCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
        <div className="text-xs">
          <p className="font-bold text-emerald-800 dark:text-emerald-200">
            Credentials Provisioned & Dispatched via Email
          </p>
          <p className="mt-0.5 text-emerald-700/80 dark:text-emerald-300/80">
            Hand over or copy these temporary access details securely. Users will be prompted to set a permanent password on first login.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
              Institution Code
            </p>
            <p className="font-mono text-base font-extrabold text-indigo-600 dark:text-indigo-400">
              {pack.schoolCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyField("Institution Code", pack.schoolCode)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy
          </button>
        </div>

        {pack.masterSecretKey && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 flex items-center gap-1">
                <KeyRound className="h-3 w-3" /> Master Secret Key
              </p>
              <p className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {pack.masterSecretKey}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyField("Master Secret Key", pack.masterSecretKey)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        )}
      </div>

      {/* Primary Admin Credentials */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
        <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold">
          <ShieldCheck className="h-4 w-4 text-indigo-500" />
          <span>School Administrator Account</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div>
            <span className="text-slate-400">Name:</span>{" "}
            <strong className="text-slate-900 dark:text-white">
              {pack.admin.fullName}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Login ID:</span>{" "}
            <strong className="font-mono text-slate-900 dark:text-white">
              {pack.admin.loginId}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Email:</span>{" "}
            <strong className="text-slate-900 dark:text-white">
              {pack.admin.email}
            </strong>
          </div>
          {pack.admin.temporaryPassword && (
            <div className="flex items-center justify-between gap-2">
              <span>
                <span className="text-slate-400">Temp Password:</span>{" "}
                <strong className="font-mono text-amber-600 dark:text-amber-400">
                  {pack.admin.temporaryPassword}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  copyField("Admin Temp Password", pack.admin.temporaryPassword)
                }
                className="text-indigo-500 hover:underline font-semibold cursor-pointer"
              >
                Copy
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Optional Bursar / Finance Officer */}
      {pack.financeOfficer && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <div className="font-bold text-slate-900 dark:text-white">
            School Finance / Bursar Account
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <span className="text-slate-400">Name:</span>{" "}
              <strong className="text-slate-900 dark:text-white">
                {pack.financeOfficer.fullName}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Login ID:</span>{" "}
              <strong className="font-mono text-slate-900 dark:text-white">
                {pack.financeOfficer.loginId}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Email:</span>{" "}
              <strong className="text-slate-900 dark:text-white">
                {pack.financeOfficer.email}
              </strong>
            </div>
            {pack.financeOfficer.temporaryPassword && (
              <div className="flex items-center justify-between gap-2">
                <span>
                  <span className="text-slate-400">Temp Password:</span>{" "}
                  <strong className="font-mono text-amber-600 dark:text-amber-400">
                    {pack.financeOfficer.temporaryPassword}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyField(
                      "Finance Temp Password",
                      pack.financeOfficer?.temporaryPassword,
                    )
                  }
                  className="text-indigo-500 hover:underline font-semibold cursor-pointer"
                >
                  Copy
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={handleCopyAll}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 transition-colors cursor-pointer"
        >
          {copiedAll ? (
            <>
              <Check className="h-4 w-4" /> Copied Full Pack
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" /> Copy Full Handover Pack
            </>
          )}
        </button>
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
}
