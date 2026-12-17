"use client";

import React from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, Printer } from "lucide-react";
import {
  downloadLoginSlipsCsv,
  formatParentCode,
  LoginSlip,
  printLoginSlips,
  SlipPrintMode,
} from "@/lib/utils/login-slips";

export interface ImportRowError {
  row?: number;
  fullName?: string;
  matricOrAdmissionNo?: string;
  error?: string;
}

/** Results of a create / import / reset: counts, per-row errors and printable slips. */
export function LoginSlipsPanel({
  slips,
  errors = [],
  createdCount,
  mode = "credentials",
  fileBase = "login-slips",
  title,
}: {
  slips: LoginSlip[];
  errors?: ImportRowError[];
  createdCount?: number;
  mode?: SlipPrintMode;
  fileBase?: string;
  title?: string;
}) {
  const created = createdCount ?? slips.length;
  const showPwd = mode === "credentials";

  const onPrint = () => {
    if (!printLoginSlips(slips, { mode, title: title || fileBase })) {
      toast.error("Please allow popups to print the slips.");
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {typeof createdCount === "number" || errors.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {created} created
          </span>
          {errors.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 font-bold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {errors.length} failed
            </span>
          )}
        </div>
      ) : null}

      {errors.length > 0 && (
        <div className="max-h-40 overflow-auto rounded-xl border border-rose-200 dark:border-rose-900/50">
          <table className="w-full text-left">
            <thead className="bg-rose-50 dark:bg-rose-950/30 text-[11px] uppercase text-rose-600">
              <tr>
                <th className="p-2">Row</th>
                <th className="p-2">Name / ID</th>
                <th className="p-2">Problem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rose-100 dark:divide-rose-900/40">
              {errors.map((e, i) => (
                <tr key={i}>
                  <td className="p-2 font-mono">{e.row ?? "—"}</td>
                  <td className="p-2 font-semibold">
                    {e.fullName || e.matricOrAdmissionNo || "—"}
                  </td>
                  <td className="p-2 text-rose-700 dark:text-rose-300">{e.error || "Failed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {slips.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-slate-700 dark:text-slate-200">
              {slips.length} login slip{slips.length === 1 ? "" : "s"}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadLoginSlipsCsv(slips, `${fileBase}.csv`, mode)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 font-bold text-white cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print slips
              </button>
            </div>
          </div>
          {showPwd && (
            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Print or download these now. Temporary passwords can&rsquo;t be shown again.
            </p>
          )}
          <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-2">Name</th>
                  <th className="p-2">Login ID</th>
                  {showPwd && <th className="p-2">Temp password</th>}
                  {slips.some((s) => s.parentLinkCode) && <th className="p-2">Parent code</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {slips.map((s, i) => (
                  <tr key={`${s.loginId}-${i}`}>
                    <td className="p-2 font-semibold">{s.fullName}</td>
                    <td className="p-2 font-mono">{s.loginId || "—"}</td>
                    {showPwd &&
                      (s.alreadyExisted ? (
                        <td className="p-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          {s.notice}
                        </td>
                      ) : (
                        <td className="p-2 font-mono">{s.temporaryPassword || "—"}</td>
                      ))}
                    {slips.some((x) => x.parentLinkCode) && (
                      <td className="p-2 font-mono">{formatParentCode(s.parentLinkCode) || "—"}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
