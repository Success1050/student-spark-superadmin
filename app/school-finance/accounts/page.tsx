"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
} from "lucide-react";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { STATIC_STALE_MS } from "@/lib/constants/query";

const ACCOUNT_TYPES = [
  "CENTRAL_BURSARY",
  "FACULTY_ACCOUNT",
  "DEPARTMENTAL_ACCOUNT",
] as const;

export default function SchoolFinanceAccountsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);

  const [bankSearch, setBankSearch] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState<string>("CENTRAL_BURSARY");
  const [resolving, setResolving] = useState(false);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [qrToken, setQrToken] = useState("");
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [verifyRes, setVerifyRes] = useState<any>(null);

  const { data: accounts = [], refetch } = useQuery({
    queryKey: ["web", "finance", "accounts"],
    queryFn: () => schoolFinanceApi.accounts(),
  });

  const { data: banks = [] } = useQuery({
    queryKey: ["web", "finance", "banks"],
    queryFn: () => schoolFinanceApi.banks(),
    staleTime: STATIC_STALE_MS,
  });

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter(
      (b: any) =>
        (b.name || "").toLowerCase().includes(q) ||
        (b.code || "").includes(q),
    );
  }, [banks, bankSearch]);

  const openAddModal = () => {
    setEditingAccount(null);
    setBankCode("");
    setBankSearch("");
    setAccountNumber("");
    setAccountName("");
    setAccountType("CENTRAL_BURSARY");
    setVerifiedName(null);
    setModalOpen(true);
  };

  const openEditModal = (acc: any) => {
    setEditingAccount(acc);
    setBankCode(acc.bankCode || "");
    setBankSearch("");
    setAccountNumber(acc.accountNumber || "");
    setAccountName(acc.accountName || "");
    setAccountType(acc.accountType || "CENTRAL_BURSARY");
    setVerifiedName(acc.accountName || null);
    setModalOpen(true);
  };

  const resolveNuban = async (code: string, num: string) => {
    if (!code || num.length !== 10) return;
    setResolving(true);
    try {
      const res = await schoolFinanceApi.resolveAccount(code, num);
      const resolved = res.accountName || "";
      setVerifiedName(resolved || null);
      if (resolved) setAccountName(resolved);
      toast.success(`Paystack Verified: ${resolved}`);
    } catch (err) {
      setVerifiedName(null);
      toast.error(extractWebApiError(err));
    } finally {
      setResolving(false);
    }
  };

  const handleAccountNumberChange = (val: string) => {
    const clean = val.replace(/\D/g, "").slice(0, 10);
    setAccountNumber(clean);
    setVerifiedName(null);
    if (clean.length === 10 && bankCode) {
      void resolveNuban(bankCode, clean);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || resolving) return;
    const bank = banks.find((b: any) => b.code === bankCode);
    const bankName = bank?.name || editingAccount?.bankName || "Bank";

    if (!accountName.trim() || accountNumber.trim().length !== 10) {
      toast.error("Please enter a valid 10-digit NUBAN account number and account name.");
      return;
    }

    setSaving(true);
    try {
      if (editingAccount) {
        await schoolFinanceApi.updateAccount(editingAccount.id, {
          accountName: accountName.trim(),
          accountNumber: accountNumber.trim(),
          bankCode: bankCode || undefined,
          bankName,
          accountType,
        });
        toast.success("Bank account updated!");
      } else {
        await schoolFinanceApi.createAccount({
          accountName: accountName.trim(),
          accountNumber: accountNumber.trim(),
          bankCode: bankCode || undefined,
          bankName,
          accountType,
        });
        toast.success("Collection account registered!");
      }
      setModalOpen(false);
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await schoolFinanceApi.deleteAccount(deleteTarget.id);
      toast.success("Bank account deleted.");
      setDeleteTarget(null);
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrToken.trim() || verifyingQr) return;
    setVerifyingQr(true);
    try {
      const res = await schoolFinanceApi
        .verifyClearanceToken(qrToken.trim())
        .catch(() => schoolFinanceApi.verifyReceiptQr(qrToken.trim()));
      setVerifyRes(res);
      toast.success("Token verified!");
    } catch (err) {
      setVerifyRes(null);
      toast.error(extractWebApiError(err));
    } finally {
      setVerifyingQr(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-finance"
        eyebrow="Disbursement NUBAN & Gate Clearance"
        title="Bank Collection Accounts & QR Verifier"
        subtitle="Manage central bursary, faculty & departmental bank accounts, resolve NUBANs via Paystack, and verify exam clearance QR tokens."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Bank Account
          </button>
        }
      />

      {/* QR Token & Clearance Verifier */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4 text-xs">
        <h2 className="text-sm font-extrabold flex items-center gap-2">
          <QrCode className="h-4 w-4 text-indigo-500" />
          Instant Receipt & Exam-Hall Clearance QR Verifier
        </h2>
        <form onSubmit={handleVerifyQr} className="flex flex-col sm:flex-row gap-2">
          <input
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
            placeholder="Enter Receipt QR Token or Student Clearance Token..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono"
          />
          <button
            type="submit"
            disabled={verifyingQr}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {verifyingQr && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Verify Token
          </button>
        </form>

        {verifyRes && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1.5">
            <p className="font-extrabold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              {verifyRes.isCleared ? "STUDENT CLEARED FOR EXAMS" : "VERIFIED RECEIPT RECORD"}
            </p>
            <p className="font-bold text-slate-900 dark:text-white">
              {verifyRes.student?.fullName || verifyRes.payerFullName || "Student"}
              {verifyRes.student?.studentProfile?.matricOrAdmissionNo
                ? ` · ${verifyRes.student.studentProfile.matricOrAdmissionNo}`
                : ""}
            </p>
            {(verifyRes.receiptNumber || verifyRes.amountKobo != null) && (
              <p className="text-slate-600 dark:text-slate-300">
                {verifyRes.receiptNumber ? `Receipt #${verifyRes.receiptNumber} · ` : ""}
                {verifyRes.amountKobo != null
                  ? `₦${Number(verifyRes.amountKobo / 100).toLocaleString()}`
                  : ""}
                {verifyRes.payment?.channel ? ` · ${verifyRes.payment.channel}` : ""}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bank Accounts Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
        {accounts.map((a: any) => (
          <div
            key={a.id}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs flex flex-col justify-between"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <StatusBadge status={a.bankName} variant="emerald" />
                {a.isDefault && <StatusBadge status="DEFAULT" variant="indigo" />}
              </div>
              <p className="font-extrabold text-sm">{a.accountName}</p>
              <p className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400">
                {a.accountNumber}
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {(a.accountType || "CENTRAL_BURSARY").replace(/_/g, " ")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {!a.isDefault && (
                <button
                  type="button"
                  onClick={async () => {
                    await schoolFinanceApi.setDefaultAccount(a.id);
                    toast.success("Set as default account!");
                    await refetch();
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Set Default
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditModal(a)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
              >
                <Pencil className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(a)}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 font-bold text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Bank Account Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingAccount ? "Edit Bank Account" : "Add Bank Account"}
        subtitle="Select commercial bank & enter 10-digit NUBAN to auto-verify via Paystack"
      >
        <form onSubmit={handleSaveAccount} className="space-y-3 text-xs">
          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300">
              Filter & Select Nigerian Bank *
            </label>
            <div className="relative mt-1 mb-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Type bank name (e.g. Access, GTBank, Zenith, Moniepoint)..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5"
              />
            </div>
            <select
              required={!editingAccount}
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
                if (accountNumber.length === 10 && e.target.value) {
                  void resolveNuban(e.target.value, accountNumber);
                }
              }}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Bank ({filteredBanks.length}) *</option>
              {filteredBanks.map((b: any, idx: number) => (
                <option key={`${b.code}-${b.id ?? b.slug ?? idx}-${idx}`} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300">
              10-Digit NUBAN Account Number *
            </label>
            <div className="mt-1 flex gap-2">
              <input
                required
                maxLength={10}
                value={accountNumber}
                onChange={(e) => handleAccountNumberChange(e.target.value)}
                placeholder="0123456789"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-bold tracking-wider"
              />
              <button
                type="button"
                disabled={resolving || !bankCode || accountNumber.length !== 10}
                onClick={() => resolveNuban(bankCode, accountNumber)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 font-bold cursor-pointer disabled:opacity-50"
              >
                {resolving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Verify
              </button>
            </div>
            {verifiedName && (
              <p className="mt-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                Paystack Verified: {verifiedName}
              </p>
            )}
          </div>

          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300">Account Name *</label>
            <input
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g. Central Bursary Revenue Account"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300">
              Account Scope / Type
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ACCOUNT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAccountType(t)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    accountType === t
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  }`}
                >
                  {t.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || resolving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            <Landmark className="h-4 w-4" />
            {saving
              ? "Saving..."
              : editingAccount
                ? "Update Bank Details"
                : "Save & Verify Account"}
          </button>
        </form>
      </ModalDialog>

      {/* Delete Confirm Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Bank Account"
      >
        <div className="space-y-4 text-xs">
          <p>
            Are you sure you want to remove{" "}
            <strong>
              {deleteTarget?.bankName} ({deleteTarget?.accountNumber})
            </strong>
            ? This action cannot be undone.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 py-2 font-bold text-white cursor-pointer"
            >
              {deleting ? "Deleting..." : "Confirm Delete"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
