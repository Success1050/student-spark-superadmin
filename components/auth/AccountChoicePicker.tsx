"use client";

import { ArrowLeft, ArrowRight, Building2, ShieldAlert, User } from "lucide-react";
import type { WebAccountChoice } from "@/lib/api/web-auth.api";

/**
 * Shown when one email (or phone) has more than one StudentSpark account:
 * a personal account and/or accounts at different schools.
 */
export function AccountChoicePicker({
  title,
  description,
  accounts,
  busyAccountId,
  error,
  onChoose,
  onBack,
}: {
  title: string;
  description?: string;
  accounts: WebAccountChoice[];
  busyAccountId: string | null;
  error?: string | null;
  onChoose: (accountId: string) => void;
  onBack: () => void;
}) {
  const busy = Boolean(busyAccountId);
  return (
    <>
      <button
        type="button"
        onClick={onBack}
        disabled={busy}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer disabled:opacity-50"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>
      <h2 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-white">{title}</h2>
      {description && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}

      {error && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-5 space-y-2.5">
        {accounts.map((account) => {
          const isSchool = account.kind === "school";
          const Icon = isSchool ? Building2 : User;
          const name = isSchool
            ? account.schoolName || account.label || "School account"
            : "Personal account";
          const subtitle = isSchool
            ? account.roleLabel || account.label || ""
            : account.roleLabel
              ? `Your own account · ${account.roleLabel}`
              : "Your own account";
          return (
            <button
              key={account.accountId}
              type="button"
              disabled={busy}
              onClick={() => onChoose(account.accountId)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3.5 text-left hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  isSchool
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    : "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">
                  {name}
                </span>
                {subtitle && (
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                    {subtitle}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {busyAccountId === account.accountId ? "Please wait..." : <ArrowRight className="h-4 w-4" />}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
