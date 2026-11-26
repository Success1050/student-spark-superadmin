"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Banknote,
  CheckCircle2,
  Loader2,
  Search,
  Send,
  Wallet,
  XCircle,
} from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { WithdrawalRow } from "@/lib/types/super-admin";
import { formatDateTime, formatNairaFromKobo } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import {
  ErrorState,
  DataTableSkeleton,
  EmptyState,
  PaginationBar,
} from "@/components/ui/DataState";
import { ModalDialog } from "@/components/ui/ModalDialog";

export function WithdrawalsTab() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);

  const [rejectTarget, setRejectTarget] = useState<WithdrawalRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: saKeys.withdrawals({ status, search: debouncedSearch, page }),
    queryFn: () =>
      commerceApi.listWithdrawals({
        status: status !== "ALL" ? status : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 25,
      }),
  });

  const handlePay = async (
    w: WithdrawalRow,
    payoutMode: "PAYSTACK" | "MANUAL" = "PAYSTACK",
  ) => {
    setBusyId(w.id);
    try {
      const res = await commerceApi.processWithdrawal(w.id, {
        action: "PAY",
        payoutMode,
      });
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["sa", "commerce"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const res = await commerceApi.processWithdrawal(rejectTarget.id, {
        action: "REJECT",
        reason: rejectReason.trim() || "Bank compliance check declined",
      });
      toast.success(res.message);
      setRejectTarget(null);
      setRejectReason("");
      void queryClient.invalidateQueries({ queryKey: ["sa", "commerce"] });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap gap-1.5">
          {["ALL", "PENDING", "APPROVED", "PAID", "REJECTED"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatus(st);
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                status === st
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by requester name or email..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3"
          />
        </div>
      </div>

      {isError && !data ? (
            <ErrorState
              title="Couldn't load withdrawal requests"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : !data?.data?.length ? (
        <EmptyState
          icon={Wallet}
          title="No withdrawal requests in queue"
          description="Author royalty and referral cashout requests appear here for compliance approval."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Bank Details</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Requested</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((w: WithdrawalRow) => {
                  const recipientCode =
                    w.paystackRecipientCode || w.wallet?.paystackRecipientCode;
                  const isTransferInFlight =
                    w.status === "APPROVED" &&
                    Boolean(w.paystackTransferCode) &&
                    w.paystackTransferStatus !== "FAILED";
                  return (
                    <tr key={w.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <UserAvatar
                            avatarUrl={w.user.avatarUrl}
                            name={w.user.fullName}
                            email={w.user.email}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900 dark:text-white">
                              {w.user.fullName || w.user.email}
                            </p>
                            <p className="flex items-center gap-1 text-[11px] text-slate-400">
                              <span className="shrink-0">{w.user.role} ·</span>
                              {w.user.school ? (
                                <>
                                  <SchoolLogo
                                    logoUrl={w.user.school.logoUrl}
                                    name={w.user.school.name}
                                    size="xs"
                                    className="!h-4 !w-4 !rounded-md !text-[7px]"
                                  />
                                  <span className="truncate">{w.user.school.name}</span>
                                </>
                              ) : (
                                <span>Independent</span>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">
                          {w.bankDetailsJson?.bankName}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {w.bankDetailsJson?.accountNumber} ·{" "}
                          {w.bankDetailsJson?.accountName}
                        </p>
                        {recipientCode && (
                          <p className="mt-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                            Paystack Recipient Linked ({recipientCode})
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatNairaFromKobo(w.amountKobo)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge label={w.status} />
                        {(w.paystackTransferCode || w.paystackTransferRef) && (
                          <p className="mt-1 font-mono text-[10px] text-slate-500 max-w-[200px] truncate">
                            {w.paystackTransferStatus || "TRANSFER"} ·{" "}
                            {w.paystackTransferCode || w.paystackTransferRef}
                          </p>
                        )}
                        {w.rejectionReason && (
                          <p className="mt-0.5 text-[10px] text-rose-500 max-w-[180px] truncate">
                            {w.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDateTime(w.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isTransferInFlight ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 font-semibold text-indigo-600 dark:text-indigo-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Transfer Processing...
                          </span>
                        ) : w.status === "PENDING" || w.status === "APPROVED" ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => handlePay(w, "PAYSTACK")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" /> Pay via Paystack
                            </button>
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => handlePay(w, "MANUAL")}
                              title="Record manual offline bank transfer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
                            >
                              <Banknote className="h-3.5 w-3.5" /> Manual
                            </button>
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => setRejectTarget(w)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Processed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.pagination && (
            <PaginationBar
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          )}
        </div>
      )}

      <ModalDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Decline Withdrawal & Refund Wallet"
        subtitle={`Rejecting immediately refunds ${formatNairaFromKobo(rejectTarget?.amountKobo)} back to the user's available wallet balance.`}
      >
        <form onSubmit={handleReject} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">
              Rejection Reason *
            </label>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Account name mismatch or unverified NUBAN details"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              Confirm Reject & Refund
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
