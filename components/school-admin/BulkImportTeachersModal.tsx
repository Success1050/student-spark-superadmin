"use client";

import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2, Upload } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  bulkImportJobsQueryKey,
  openBulkImportJob,
} from "@/components/school-admin/BulkImportJobsTracker";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { LoginSlip, normalizeLoginSlip } from "@/lib/utils/login-slips";
import {
  downloadTeacherSample,
  mapTeacherSheet,
  readSheetRows,
  TeacherImportRow,
} from "@/lib/utils/roster-import";
import { ImportRowError, LoginSlipsPanel } from "@/components/school-admin/LoginSlipsPanel";

const MAX_ROWS = 500;

export function BulkImportTeachersModal({
  open,
  onClose,
  schoolId,
  schoolCode,
  schoolName,
  seatsLeft,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  schoolId: string;
  schoolCode?: string;
  schoolName?: string;
  /** Staff seats left on the plan (null = unlimited / not enforced). */
  seatsLeft?: number | null;
  onImported?: () => void | Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<TeacherImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    created: number;
    slips: LoginSlip[];
    errors: ImportRowError[];
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setRows([]);
      setFileName("");
      setResult(null);
      setSubmitting(false);
    }
  }, [open]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
      toast.error("Upload a .csv or .xlsx file.");
      return;
    }
    try {
      const mapped = mapTeacherSheet(await readSheetRows(file));
      if (!mapped) {
        toast.error('No "fullName" column found. Download the sample to see the expected columns.');
        return;
      }
      if (!mapped.length) {
        toast.error("No teacher rows found in this file.");
        return;
      }
      setRows(mapped);
      setFileName(file.name);
      setResult(null);
    } catch {
      toast.error("Couldn't read this file. Save it as .csv or .xlsx and try again.");
    }
  };

  const overLimit = rows.length > MAX_ROWS;
  const overSeats = typeof seatsLeft === "number" && rows.length > seatsLeft;

  const handleSubmit = async () => {
    if (!rows.length || !schoolId || submitting || overLimit) return;
    setSubmitting(true);
    try {
      const res = await schoolAdminPortalApi.bulkImportStaff(schoolId, rows);
      if (res?.queued && res?.jobId) {
        const submittedCount = rows.length;
        setRows([]);
        setFileName("");
        await queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(schoolId) });
        onClose();
        toast.info(
          `Importing ${submittedCount} teacher${submittedCount === 1 ? "" : "s"} in the background — you can continue working.`,
          {
            duration: 8000,
            action: {
              label: "View progress",
              onClick: () => openBulkImportJob(res.jobId),
            },
          },
        );
        return;
      }
      const rawSlips: any[] = res?.slips || res?.credentialSlips || [];
      const slips = rawSlips.map((sl) =>
        normalizeLoginSlip(sl, { kind: "staff", schoolCode, schoolName }),
      );
      const errors: ImportRowError[] = (res?.errors || []).map((er: any) => ({
        ...er,
        // Errors report the sheet row (sourceRow), not the array position.
        fullName: er.fullName || rows.find((r) => r.sourceRow === er.row)?.fullName,
      }));
      const created = res?.created ?? res?.createdCount ?? slips.length;
      setResult({ created, slips, errors });
      setRows([]);
      if (errors.length) toast.warning(`Imported ${created} staff. ${errors.length} row(s) need fixing.`);
      else toast.success(`Imported ${created} staff.`);
      await onImported?.();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Bulk import teachers"
      subtitle="Upload a CSV or Excel sheet. Email is optional: staff without one sign in with their staff ID."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        {result ? (
          <>
            <LoginSlipsPanel
              slips={result.slips}
              errors={result.errors}
              createdCount={result.created}
              fileBase="staff-login-slips"
              title="Staff login slips"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer"
              >
                Import another file
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-indigo-600 px-4 py-1.5 font-bold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="flex-1 flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-emerald-400/70 dark:border-emerald-600/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 hover:bg-emerald-50 dark:hover:bg-emerald-950/35">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Upload className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {fileName || "Choose .csv or .xlsx file"}
                  </p>
                  <p className="text-[11px] text-slate-500">Up to {MAX_ROWS} teachers per file</p>
                </div>
                <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => void downloadTeacherSample()}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 px-4 py-3 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download sample
              </button>
            </div>

            {rows.length > 0 && (
              <>
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  {rows.length} teacher{rows.length === 1 ? "" : "s"} ready
                  {rows.length > 15 ? " (showing first 15)" : ""}
                </p>
                {overLimit && (
                  <p className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-2.5 font-semibold text-rose-700 dark:text-rose-300">
                    Max {MAX_ROWS} rows per import. Split the file and try again.
                  </p>
                )}
                {!overLimit && overSeats && (
                  <p className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2.5 font-semibold text-amber-700 dark:text-amber-300">
                    Your plan has only {seatsLeft} staff seat{seatsLeft === 1 ? "" : "s"} left. The import may be refused.
                  </p>
                )}
                <div className="max-h-64 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="p-2">Full name</th>
                        <th className="p-2">Staff ID</th>
                        <th className="p-2">Email</th>
                        <th className="p-2">Phone</th>
                        <th className="p-2">Title</th>
                        <th className="p-2">Gender</th>
                        <th className="p-2">Employment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rows.slice(0, 15).map((r, i) => (
                        <tr key={i}>
                          <td className="p-2 font-semibold">{r.fullName}</td>
                          <td className="p-2 font-mono">{r.staffId || "Auto"}</td>
                          <td className="p-2 text-slate-500">{r.email || "No email"}</td>
                          <td className="p-2">{r.phoneNumber || "—"}</td>
                          <td className="p-2">{r.title || "—"}</td>
                          <td className="p-2">{r.gender || "—"}</td>
                          <td className="p-2">{r.employmentType || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRows([]);
                      setFileName("");
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={submitting || overLimit}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {submitting ? "Importing..." : `Import ${rows.length} teacher${rows.length === 1 ? "" : "s"}`}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </ModalDialog>
  );
}
