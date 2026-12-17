"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Clock,
  Copy,
  ExternalLink,
  History,
  Share2,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { walletAndPlansApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { STATIC_STALE_MS } from "@/lib/constants/query";

export default function StudentReferralsWalletPage() {
  const user = useWebAuthStore((s) => s.user);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [withdrawNaira, setWithdrawNaira] = useState("");
  const [resolvingBank, setResolvingBank] = useState(false);
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [rightTab, setRightTab] = useState<"FRIENDS" | "HISTORY">("FRIENDS");
  const hydratedBankRef = useRef(false);

  const { data: overview, refetch: refetchWallet } = useQuery({
    queryKey: ["web", "referrals", "overview"],
    queryFn: () => walletAndPlansApi.referralOverview(),
  });

  const { data: historyRes, refetch: refetchHistory } = useQuery({
    queryKey: ["web", "referrals", "history"],
    queryFn: () => walletAndPlansApi.referralHistory(),
  });

  const { data: credits, refetch: refetchCredits } = useQuery({
    queryKey: ["web", "credits", "wallet"],
    queryFn: () => walletAndPlansApi.creditsWallet(),
  });

  const { data: referred = [] } = useQuery({
    queryKey: ["web", "referrals", "users"],
    queryFn: () => walletAndPlansApi.referredUsers(),
  });

  const { data: banks = [] } = useQuery({
    queryKey: ["web", "referrals", "banks"],
    queryFn: () => walletAndPlansApi.banks(),
    staleTime: STATIC_STALE_MS,
  });

  useEffect(() => {
    if (hydratedBankRef.current || !overview?.savedBankDetails) return;
    hydratedBankRef.current = true;
    const saved = overview.savedBankDetails;
    if (saved.bankCode) setBankCode(saved.bankCode);
    if (saved.accountNumber) setAccountNumber(saved.accountNumber);
    if (saved.accountName) setAccountName(saved.accountName);
  }, [overview]);

  useEffect(() => {
    if (!bankCode || accountNumber.length !== 10) return;
    let active = true;
    setResolvingBank(true);
    void walletAndPlansApi
      .resolveBank(accountNumber, bankCode)
      .then((res) => {
        if (active && res?.accountName) {
          setAccountName(res.accountName);
        }
      })
      .catch(() => {
        // User can manually trigger Verify to view error details
      })
      .finally(() => {
        if (active) setResolvingBank(false);
      });
    return () => {
      active = false;
    };
  }, [bankCode, accountNumber]);

  const code = overview?.referralCode || user?.referralCode || "SPARK";
  const shareMessage = `Join me on StudentSpark AI Study & School Companion! Use my referral code ${code} when signing up so we both earn rewards.`;

  const handleResolveBank = async () => {
    if (!bankCode || accountNumber.length !== 10) {
      toast.error("Select a bank and enter a valid 10-digit NUBAN account number.");
      return;
    }
    setResolvingBank(true);
    try {
      const res = await walletAndPlansApi.resolveBank(accountNumber, bankCode);
      setAccountName(res.accountName || "");
      toast.success(`Resolved: ${res.accountName}`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setResolvingBank(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const bank = banks.find((b: any) => b.code === bankCode);
    const amountKobo = Math.round(Number(withdrawNaira) * 100);
    if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
      toast.error("Enter a valid withdrawal amount.");
      return;
    }
    setSubmittingWithdraw(true);
    try {
      await walletAndPlansApi.requestWithdrawal({
        amountKobo,
        bankCode,
        bankName: bank?.name || "Bank",
        accountNumber,
        accountName,
      });
      toast.success("Withdrawal request submitted!");
      setWithdrawNaira("");
      await Promise.all([refetchWallet(), refetchHistory()]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleShareInvite = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: "StudentSpark Referral", text: shareMessage });
      } else {
        await navigator.clipboard?.writeText(shareMessage);
        toast.success("Invite message copied to clipboard!");
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const ledgerItems: any[] =
    historyRes?.transactions ||
    historyRes?.withdrawals ||
    historyRes?.items ||
    (Array.isArray(historyRes) ? historyRes : []);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/app"
        eyebrow="Scholar Rewards & Spark Credits"
        title="Referral Wallet & Credits"
        subtitle="Share your invite code, earn instant cash commissions on subscriptions & withdraw directly to your bank account."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(code);
                toast.success(`Referral code copied: ${code}`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" /> Code: {code}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <ExternalLink className="h-3.5 w-3.5" /> WhatsApp
            </a>
            <button
              type="button"
              onClick={() => void handleShareInvite()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" /> Share
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-6">
        <KpiCard
          title="Available Cash"
          value={`₦${Number((overview?.availableBalanceKobo ?? 0) / 100).toLocaleString()}`}
          icon={Wallet}
          accent="emerald"
        />
        <KpiCard
          title="Pending Payout"
          value={`₦${Number((overview?.pendingWithdrawalKobo ?? overview?.pendingBalanceKobo ?? 0) / 100).toLocaleString()}`}
          icon={Clock}
          accent="amber"
        />
        <KpiCard
          title="Paid Out"
          value={`₦${Number((overview?.totalWithdrawnKobo ?? overview?.paidOutKobo ?? 0) / 100).toLocaleString()}`}
          icon={Wallet}
          accent="indigo"
        />
        <KpiCard
          title="Total Earned"
          value={`₦${Number((overview?.totalEarnedKobo ?? 0) / 100).toLocaleString()}`}
          icon={Wallet}
          accent="indigo"
        />
        <KpiCard title="Referred Scholars" value={referred.length} icon={Users} accent="cyan" />
        <KpiCard
          title="Spark Credits"
          value={credits?.balance ?? 0}
          subtitle={credits?.autoUse ? "Auto-use enabled" : "Manual unlock"}
          icon={Sparkles}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <form
          onSubmit={handleWithdraw}
          className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-extrabold">Withdraw Referral Earnings</h2>
          <select
            required
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          >
            <option value="">Select Bank *</option>
            {banks.map((b: any, idx: number) => (
              <option key={`${b.code}-${b.id ?? b.slug ?? idx}-${idx}`} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              required
              maxLength={10}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit NUBAN Account Number"
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
            />
            <button
              type="button"
              disabled={resolvingBank}
              onClick={() => void handleResolveBank()}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-bold cursor-pointer disabled:opacity-50"
            >
              {resolvingBank ? "..." : "Verify"}
            </button>
          </div>
          <input
            required
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Verified Account Name"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <input
            required
            type="number"
            min={100}
            value={withdrawNaira}
            onChange={(e) => setWithdrawNaira(e.target.value)}
            placeholder="Withdrawal Amount (₦)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <button
            type="submit"
            disabled={submittingWithdraw}
            className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {submittingWithdraw ? "Submitting..." : "Request Bank Payout"}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">Spark Credits &amp; Activity</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await walletAndPlansApi.setCreditAutoUse(!credits?.autoUse);
                  toast.success("Credit auto-use setting updated");
                  await refetchCredits();
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 font-bold cursor-pointer"
              >
                {credits?.autoUse ? "Disable Auto-Use" : "Enable Auto-Use"}
              </button>
              <Link
                href="/app/profile?tab=CREDITS"
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 font-bold text-white hover:bg-amber-400"
              >
                <Sparkles className="h-3 w-3" />
                Top-Up Packs
              </Link>
            </div>
          </div>

          <div className="flex gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setRightTab("FRIENDS")}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                rightTab === "FRIENDS"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Referred Friends ({referred.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab("HISTORY")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                rightTab === "HISTORY"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Transactions &amp; Withdrawals ({ledgerItems.length})
            </button>
          </div>

          {rightTab === "FRIENDS" ? (
            referred.length === 0 ? (
              <p className="py-6 text-center text-slate-400">
                Share your code to start earning referral rewards.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {referred.map((r: any, idx: number) => (
                  <div
                    key={r.id ? `${r.id}-${idx}` : idx}
                    className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-2.5"
                  >
                    <div>
                      <p className="font-bold">{r.fullName || r.email}</p>
                      {r.createdAt && (
                        <p className="text-[10px] text-slate-400">
                          Joined {new Date(r.createdAt).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={r.status || "JOINED"} variant="emerald" />
                  </div>
                ))}
              </div>
            )
          ) : ledgerItems.length === 0 ? (
            <p className="py-6 text-center text-slate-400">
              No referral commission or payout transactions yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {ledgerItems.map((tx: any, idx: number) => (
                <div
                  key={tx.id ? `${tx.id}-${idx}` : idx}
                  className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-2.5"
                >
                  <div>
                    <p className="font-bold">{tx.description || tx.type || "Transaction"}</p>
                    <p className="text-[10px] text-slate-400">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleString() : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                      ₦{Number((tx.amountKobo ?? tx.amount ?? 0) / 100).toLocaleString()}
                    </p>
                    {tx.status && <StatusBadge status={tx.status} variant="indigo" />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
