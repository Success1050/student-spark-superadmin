"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { toast } from "sonner";
import { CheckCircle2, Eye, FileSpreadsheet, Loader2, Upload, XCircle } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { extractWebApiError, WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";

export default function SchoolFinanceTransfersPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const schoolId = user?.schoolId || "";

  const [previewProof, setPreviewProof] = useState<any | null>(null);
  const [rejectProof, setRejectProof] = useState<any | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const [csvAccountId, setCsvAccountId] = useState("");
  const [reconciling, setReconciling] = useState(false);
  const [csvResult, setCsvResult] = useState<any>(null);

  const { data: pending = [], isLoading, refetch } = useQuery({
    queryKey: ["web", "finance", "pending-transfers"],
    queryFn: () => schoolFinanceApi.pendingTransfers(),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["web", "finance", "accounts"],
    queryFn: () => schoolFinanceApi.accounts(),
  });

  useEffect(() => {
    if (!schoolId || !accessToken) return;
    const sock = io(`${WEB_WS_BASE_URL}/finance-live`, {
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });
    sock.emit("watch_school", { schoolId });
    sock.on("finance:live_update", () => {
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    });
    return () => {
      sock.disconnect();
    };
  }, [schoolId, accessToken, queryClient]);

  const handleReview = async (
    id: string,
    status: "APPROVED" | "REJECTED",
    reviewNotes?: string,
  ) => {
    if (reviewingId) return;
    setReviewingId(id);
    try {
      await schoolFinanceApi.reviewTransfer(id, {
        status,
        reviewNotes: reviewNotes?.trim() || undefined,
      });
      toast.success(
        status === "APPROVED"
          ? "Proof confirmed! Receipt dispatched to student."
          : "Transfer proof declined and student notified.",
      );
      setPreviewProof(null);
      setRejectProof(null);
      setRejectNotes("");
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setReviewingId(null);
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setReconciling(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const csvText = String(reader.result || "");
        const res = await schoolFinanceApi.reconcileCsv({
          fileName: file.name,
          csvText,
          paymentAccountId: csvAccountId || undefined,
        });
        setCsvResult(res);
        toast.success(
          `Reconciled ${res.matchedRows ?? 0} of ${res.totalRows ?? 0} statement rows!`,
        );
        await refetch();
        queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
      } catch (err) {
        toast.error(extractWebApiError(err));
      } finally {
        setReconciling(false);
      }
    };
    reader.onerror = () => {
      setReconciling(false);
      toast.error("Could not read CSV file.");
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-finance"
        eyebrow="Payment Evidence & Statement Match"
        title="Bank Transfer Proofs & CSV Reconciliation"
        subtitle="Review student bank transfer receipts for instant clearance and bulk-reconcile uploaded bank statement CSV exports."
      />

      {/* Bulk Bank Statement CSV Reconciliation Engine Card */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <h2 className="text-sm font-extrabold text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
            Bulk Bank Statement Reconciliation
          </h2>
          <p className="text-indigo-700/80 dark:text-indigo-300/80">
            Upload a Nigerian bank statement CSV to auto-match student payment references and clear invoices in one pass.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 0 && (
            <select
              value={csvAccountId}
              onChange={(e) => setCsvAccountId(e.target.value)}
              className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
            >
              <option value="">All / Auto-Match Bank Accounts</option>
              {accounts.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.bankName} · {a.accountNumber}
                </option>
              ))}
            </select>
          )}
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 font-bold text-white cursor-pointer">
            {reconciling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            {reconciling ? "Reconciling CSV..." : "Select & Reconcile Bank CSV"}
            <input
              type="file"
              accept=".csv,.txt,text/csv"
              disabled={reconciling}
              onChange={handleCsvUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {csvResult && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs space-y-1">
          <p className="font-extrabold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <FileSpreadsheet className="h-4 w-4" />
            CSV Batch Complete: {csvResult.matchedRows ?? 0} matched ·{" "}
            {csvResult.unmatchedRows ?? 0} unmatched · {csvResult.totalRows ?? 0} total rows
          </p>
          <p className="font-bold">
            Total reconciled: ₦{Number((csvResult.totalReconciledKobo ?? 0) / 100).toLocaleString()}
          </p>
        </div>
      )}

      {/* Pending Transfer Proofs */}
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold">
            Pending Student Bank Transfer Proofs ({pending.length})
          </h3>
        </div>

        {isLoading ? (
          <p className="text-slate-500 py-4">Loading transfer proofs...</p>
        ) : pending.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-1 text-slate-500">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <p className="font-bold text-slate-700 dark:text-slate-200">All Proofs Cleared!</p>
            <p>There are no pending bank transfer proofs waiting for bursar approval.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pending.map((ev: any) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      avatarUrl={ev.student?.avatarUrl}
                      name={ev.student?.fullName || ev.payerName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm truncate">
                        {ev.student?.fullName || ev.payerName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ev.student?.studentProfile?.matricOrAdmissionNo ||
                          ev.student?.loginId ||
                          "Student"}{" "}
                        · {ev.student?.studentProfile?.department?.name || "Department"}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status="PENDING" variant="amber" />
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Fee Structure</span>
                    <strong>{ev.invoice?.feeStructure?.title || ev.invoice?.invoiceNumber}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Transfer Amount</span>
                    <strong className="text-emerald-600 font-mono">
                      ₦{Number((ev.transferAmountKobo ?? 0) / 100).toLocaleString()}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payer & Bank</span>
                    <strong>
                      {ev.payerName} ({ev.payerBankName || "Bank"})
                    </strong>
                  </div>
                  {ev.submissionNotes && (
                    <p className="pt-1 text-[11px] italic text-slate-500">
                      &ldquo;{ev.submissionNotes}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {ev.proofImageUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewProof(ev)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-indigo-600" />
                      View Proof Image
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={reviewingId === ev.id}
                    onClick={() => handleReview(ev.id, "APPROVED")}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {reviewingId === ev.id ? "Processing..." : "Approve"}
                  </button>
                  <button
                    type="button"
                    disabled={reviewingId === ev.id}
                    onClick={() => {
                      setRejectProof(ev);
                      setRejectNotes("");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800 px-3 py-1.5 font-bold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Image Modal */}
      <ModalDialog
        open={Boolean(previewProof)}
        onClose={() => setPreviewProof(null)}
        title={`Transfer Receipt · ${previewProof?.payerName || ""}`}
      >
        {previewProof?.proofImageUrl && (
          <div className="space-y-4 text-xs">
            <img
              src={previewProof.proofImageUrl}
              alt="Transfer receipt"
              className="w-full max-h-[65vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-950"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleReview(previewProof.id, "APPROVED")}
                className="flex-1 rounded-xl bg-emerald-600 py-2 font-bold text-white cursor-pointer"
              >
                Approve Proof
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewProof;
                  setPreviewProof(null);
                  setRejectProof(target);
                }}
                className="flex-1 rounded-xl border border-rose-200 py-2 font-bold text-rose-600 cursor-pointer"
              >
                Decline Proof
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Decline Reason Modal */}
      <ModalDialog
        open={Boolean(rejectProof)}
        onClose={() => setRejectProof(null)}
        title="Decline Transfer Proof"
        subtitle={`Provide feedback for ${rejectProof?.student?.fullName || rejectProof?.payerName || "student"}`}
      >
        <div className="space-y-3 text-xs">
          <textarea
            rows={3}
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
            placeholder="Reason for declining (e.g. Blurred receipt, amount mismatch, unverified sender)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRejectProof(null)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reviewingId === rejectProof?.id}
              onClick={() => rejectProof && handleReview(rejectProof.id, "REJECTED", rejectNotes)}
              className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 py-2 font-bold text-white cursor-pointer"
            >
              Confirm Decline
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
