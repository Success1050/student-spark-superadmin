"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  AlertCircle,
  Award,
  Building2,
  Camera,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  FileText,
  Info,
  Loader2,
  Lock,
  QrCode,
  Receipt,
  RefreshCw,
  Repeat,
  ShieldCheck,
  UploadCloud,
  X,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { campusApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { launchPaystackCheckout } from "@/lib/utils/paystack-web";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";

export interface StudentFeesWorkspaceProps {
  studentId?: string;
  schoolId?: string;
  schoolName?: string | null;
  schoolLogoUrl?: string | null;
  isParent?: boolean;
  isTertiary?: boolean;
  onPaymentVerified?: () => void | Promise<void>;
}

interface PendingFeeVerify {
  userId: string;
  invoiceId: string;
  reference: string;
  amountNum: number;
}

function formatNaira(kobo?: number | null): string {
  if (!kobo && kobo !== 0) return "₦0";
  return `₦${Number(kobo / 100).toLocaleString()}`;
}

function getPendingVerifyKey(uid?: string | null): string | null {
  return uid ? `studentspark_pending_fee_verify_${uid}` : null;
}

function getInvoiceTermLabel(inv: any): string {
  const fs = inv?.feeStructure || {};
  const termName = fs.term?.name || fs.termOrSemester || "";
  const sessionName = fs.sessionName || "";
  if (termName && sessionName && !String(termName).includes(sessionName)) {
    return `${termName} (${sessionName})`;
  }
  return termName || sessionName || "Current Session";
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTimeLabel(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getValidSubaccountCode(code?: string | null): string | undefined {
  const raw = String(code || "").trim();
  if (!raw || !raw.startsWith("ACCT_")) return undefined;
  const lower = raw.toLowerCase();
  if (
    lower.includes("futo_") ||
    lower.includes("dummy") ||
    lower.includes("placeholder") ||
    lower.includes("sample")
  ) {
    return undefined;
  }
  return raw;
}

export function StudentFeesWorkspace({
  studentId,
  schoolId,
  schoolName: propSchoolName,
  schoolLogoUrl: propSchoolLogoUrl,
  isParent = false,
  isTertiary = false,
  onPaymentVerified,
}: StudentFeesWorkspaceProps) {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const effectiveSchoolId = schoolId || user?.schoolId || undefined;

  const [selectedTermFilter, setSelectedTermFilter] = useState<string>("ALL");

  // Payment modal state
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payMode, setPayMode] = useState<"ONLINE" | "TRANSFER">("ONLINE");

  // Online Paystack state
  const [onlineAmountNaira, setOnlineAmountNaira] = useState("");
  const [isPayingOnline, setIsPayingOnline] = useState(false);
  const [pendingVerify, setPendingVerify] = useState<PendingFeeVerify | null>(null);

  // Bank transfer proof state
  const [payerName, setPayerName] = useState(user?.fullName || "");
  const [payerBank, setPayerBank] = useState("");
  const [transferAmountNaira, setTransferAmountNaira] = useState("");
  const [proofNotes, setProofNotes] = useState("");
  const [proofFile, setProofFile] = useState<{
    name: string;
    base64: string;
    previewUrl?: string;
  } | null>(null);
  const [isSubmittingProof, setIsSubmittingProof] = useState(false);

  // Active digital receipt modal
  const [activeReceipt, setActiveReceipt] = useState<any | null>(null);

  const invoiceScope = studentId || effectiveSchoolId ? { studentId, schoolId: effectiveSchoolId } : undefined;
  const clearanceScope = studentId ? { studentId, schoolId: effectiveSchoolId } : undefined;
  const accountsScope = effectiveSchoolId || studentId ? { schoolId: effectiveSchoolId, studentId } : undefined;

  const {
    data: clearance,
    isLoading: loadingClearance,
    refetch: refetchClearance,
  } = useQuery({
    queryKey: ["web", "finance", "clearance", studentId || "self", effectiveSchoolId || ""],
    queryFn: () => campusApi.myClearance(clearanceScope),
    enabled: Boolean(user?.id) && (!isParent || Boolean(studentId)),
  });

  const {
    data: invoices = [],
    isLoading: loadingInvoices,
    refetch: refetchInvoices,
  } = useQuery({
    queryKey: ["web", "finance", "invoices", studentId || "self", effectiveSchoolId || ""],
    queryFn: () => campusApi.myInvoices(invoiceScope),
    enabled: Boolean(user?.id) && (!isParent || Boolean(studentId)),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["web", "finance", "accounts", effectiveSchoolId || studentId || "self"],
    queryFn: () => campusApi.paymentAccounts(accountsScope),
    enabled: Boolean(user?.id) && (!isParent || Boolean(effectiveSchoolId || studentId)),
  });

  // Load scoped pending Paystack verification ref from localStorage
  useEffect(() => {
    try {
      window.localStorage.removeItem("studentspark_pending_fee_verify");
      const storageKey = getPendingVerifyKey(user?.id);
      if (!storageKey || !user?.id) {
        setPendingVerify(null);
        return;
      }
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) {
        setPendingVerify(null);
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed?.userId === user.id && parsed?.invoiceId && parsed?.reference) {
        setPendingVerify(parsed);
      } else {
        window.localStorage.removeItem(storageKey);
        setPendingVerify(null);
      }
    } catch {
      setPendingVerify(null);
    }
  }, [user?.id]);

  const savePendingVerify = (
    next: { invoiceId: string; reference: string; amountNum: number } | null,
  ) => {
    const uid = user?.id;
    const storageKey = getPendingVerifyKey(uid);
    if (!next || !uid || !storageKey) {
      setPendingVerify(null);
      try {
        if (storageKey) window.localStorage.removeItem(storageKey);
      } catch {
        // ignore storage errors
      }
      return;
    }
    const scoped: PendingFeeVerify = { ...next, userId: uid };
    setPendingVerify(scoped);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(scoped));
    } catch {
      // ignore storage errors
    }
  };

  const visiblePendingVerify = useMemo(() => {
    if (!user?.id || !pendingVerify || pendingVerify.userId !== user.id) return null;
    if (!Array.isArray(invoices)) return null;
    const match = invoices.find((inv: any) => inv.id === pendingVerify.invoiceId);
    if (!match) return null;
    if (match.status === "PAID" || Number(match.balanceAmountKobo ?? 0) <= 0) return null;
    return pendingVerify;
  }, [user?.id, pendingVerify, invoices]);

  useEffect(() => {
    if (!loadingInvoices && Array.isArray(invoices) && pendingVerify && user?.id) {
      const belongs = pendingVerify.userId === user.id;
      const match = invoices.find((inv: any) => inv.id === pendingVerify.invoiceId);
      const cleared = match && (match.status === "PAID" || Number(match.balanceAmountKobo ?? 0) <= 0);
      if (!belongs || !match || cleared) {
        savePendingVerify(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, loadingInvoices, user?.id]);

  const availableTermOptions = useMemo(() => {
    if (!Array.isArray(invoices)) return [];
    const set = new Set<string>();
    for (const inv of invoices) {
      const label = getInvoiceTermLabel(inv);
      if (label) set.add(label);
    }
    return Array.from(set);
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    if (!Array.isArray(invoices)) return [];
    if (selectedTermFilter === "ALL") return invoices;
    return invoices.filter((inv: any) => getInvoiceTermLabel(inv) === selectedTermFilter);
  }, [invoices, selectedTermFilter]);

  const allPaymentReceipts = useMemo(() => {
    const list: Array<{
      receipt: any;
      invoiceTitle: string;
      invoiceNumber: string;
      termLabel: string;
    }> = [];
    const seen = new Set<string>();
    for (const inv of filteredInvoices) {
      const termLabel = getInvoiceTermLabel(inv);
      const invReceipts = Array.isArray(inv.receipts) ? inv.receipts : [];
      for (const r of invReceipts) {
        if (!r?.id || seen.has(r.id)) continue;
        seen.add(r.id);
        list.push({
          receipt: r,
          invoiceTitle: inv.feeStructure?.title || inv.title || r.feeCategory || "Tuition Fee",
          invoiceNumber: inv.invoiceNumber,
          termLabel,
        });
      }
    }
    return list.sort(
      (a, b) =>
        new Date(b.receipt.issuedAt || 0).getTime() -
        new Date(a.receipt.issuedAt || 0).getTime(),
    );
  }, [filteredInvoices]);

  const defaultAccount = useMemo(() => {
    if (!Array.isArray(accounts) || accounts.length === 0) return null;
    return (
      selectedInvoice?.feeStructure?.paymentAccount ||
      accounts.find((a: any) => a.isDefault) ||
      accounts[0]
    );
  }, [accounts, selectedInvoice]);

  const platformFeeNaira = (clearance?.platformFeeKobo ?? 30000) / 100;
  const enteredFeeNaira = parseFloat(onlineAmountNaira || "0") || 0;
  const totalOnlineNaira = enteredFeeNaira > 0 ? enteredFeeNaira + platformFeeNaira : 0;

  const refreshAllFinance = async () => {
    await Promise.all([
      refetchInvoices(),
      refetchClearance(),
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] }),
      queryClient.invalidateQueries({ queryKey: ["web", "campus"] }),
      queryClient.invalidateQueries({ queryKey: ["web", "parent"] }),
    ]);
    await onPaymentVerified?.();
  };

  const handleOpenPay = (inv: any) => {
    const balKobo = Number(inv.balanceAmountKobo ?? inv.balanceKobo ?? inv.totalAmountKobo ?? 0);
    setSelectedInvoice(inv);
    setPayMode("ONLINE");
    setOnlineAmountNaira(String(balKobo / 100));
    setTransferAmountNaira(String(balKobo / 100));
    setPayerName(user?.fullName || "");
    setPayerBank("");
    setProofNotes("");
    setProofFile(null);
    setIsPayModalOpen(true);
  };

  const verifyPaymentWithRetry = async (
    invoiceId: string,
    reference: string,
    displayAmountNum: number,
    attempt = 1,
  ) => {
    try {
      setIsPayingOnline(true);
      savePendingVerify({ invoiceId, reference, amountNum: displayAmountNum });
      const verifyRes = await campusApi.verifyFeePaystack(invoiceId, reference);
      savePendingVerify(null);
      toast.success(
        `₦${displayAmountNum.toLocaleString()} paid via Paystack! Receipt #${verifyRes.receipt?.receiptNumber || "ISSUED"} generated.`,
      );
      setIsPayModalOpen(false);
      await refreshAllFinance();
      if (verifyRes.receipt) {
        setActiveReceipt(verifyRes.receipt);
      }
      setIsPayingOnline(false);
    } catch (err: any) {
      const msg = extractWebApiError(err);
      const lower = msg.toLowerCase();
      const isTransient = lower.includes("abort") || lower.includes("timed out") || lower.includes("network");
      if (isTransient && attempt < 2) {
        window.setTimeout(() => {
          void verifyPaymentWithRetry(invoiceId, reference, displayAmountNum, attempt + 1);
        }, 1000);
        return;
      }
      setIsPayingOnline(false);
      toast.error(msg || "Payment confirmation timed out. Use Verify Now on the banner above.");
    }
  };

  const handleOnlinePaystackSubmit = async () => {
    if (!selectedInvoice || isPayingOnline) return;
    const amountNum = parseFloat(onlineAmountNaira);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      toast.error("Please enter a valid amount in Naira.");
      return;
    }
    const maxNaira = Number(selectedInvoice.balanceAmountKobo ?? selectedInvoice.totalAmountKobo ?? 0) / 100;
    if (maxNaira > 0 && amountNum > maxNaira) {
      toast.error(`Amount cannot exceed invoice balance (₦${maxNaira.toLocaleString()}).`);
      return;
    }
    if (selectedInvoice.feeStructure?.allowPartialPayment === false && maxNaira > 0 && amountNum < maxNaira) {
      toast.error(`This fee requires full balance settlement (₦${maxNaira.toLocaleString()}).`);
      return;
    }
    const amountKobo = Math.round(amountNum * 100);

    try {
      setIsPayingOnline(true);
      const init = await campusApi.initFeePaystack(selectedInvoice.id, amountKobo);
      const validSubaccount = getValidSubaccountCode(init.subaccountCode);
      const targetInvoiceId = selectedInvoice.id;

      savePendingVerify({
        invoiceId: targetInvoiceId,
        reference: init.paystackReference,
        amountNum,
      });

      await launchPaystackCheckout({
        key: init.publicKey || init.paystackPublicKey,
        email: init.email || user?.email,
        amountKobo: Number(init.totalChargeKobo ?? init.amountKobo ?? amountKobo),
        reference: init.paystackReference,
        subaccountCode: validSubaccount,
        transactionChargeKobo: validSubaccount ? Number(init.platformFeeKobo || 0) : undefined,
        bearer: "account",
        metadata: init.metadata,
        onSuccess: async (ref) => {
          await verifyPaymentWithRetry(targetInvoiceId, ref || init.paystackReference, amountNum, 1);
        },
        onCancel: () => {
          setIsPayingOnline(false);
          toast.info("Paystack checkout closed. If you already transferred, click Verify Now on the banner.");
        },
      });
    } catch (err) {
      setIsPayingOnline(false);
      toast.error(extractWebApiError(err));
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error("Transfer receipt file must be 6MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      setProofFile({
        name: file.name,
        base64,
        previewUrl: file.type.startsWith("image/") ? result : undefined,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice || isSubmittingProof) return;
    if (!payerName.trim()) {
      toast.error("Please enter Payer Full Name.");
      return;
    }
    const amountNum = parseFloat(transferAmountNaira);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      toast.error("Please enter a valid transfer amount.");
      return;
    }

    try {
      setIsSubmittingProof(true);
      await campusApi.submitTransferEvidence({
        invoiceId: selectedInvoice.id,
        payerName: payerName.trim(),
        payerBankName: payerBank.trim() || undefined,
        transferAmountKobo: Math.round(amountNum * 100),
        proofBase64: proofFile?.base64,
        fileName: proofFile?.name,
        submissionNotes: proofNotes.trim() || undefined,
      });

      toast.success(
        "Proof submitted to Bursary! Your invoice will update as soon as the Bursar confirms credit.",
      );
      setIsPayModalOpen(false);
      setProofFile(null);
      setProofNotes("");
      await refreshAllFinance();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setIsSubmittingProof(false);
    }
  };

  const handleDownloadReceiptPdf = (r: any) => {
    const displaySchool =
      propSchoolName ||
      clearance?.student?.schoolName ||
      user?.schoolName ||
      "Official Institution Bursary";
    const studentDisplayName =
      r.payerFullName || clearance?.student?.fullName || user?.fullName || "Student";
    const studentMatric =
      r.payerMatricOrAdmissionNo || clearance?.student?.matricOrAdmissionNo || "—";

    const win = window.open("", "_blank", "width=820,height=860");
    if (!win) {
      toast.error("Please allow popups to download or print your receipt PDF.");
      return;
    }

    win.document.open();
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt-${escapeHtml(r.receiptNumber)}</title>
  <style>
    @page { size: A4 portrait; margin: 16mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; padding: 28px; }
    .header { text-align: center; border-bottom: 2px solid #15803d; padding-bottom: 14px; margin-bottom: 20px; }
    .seal { display: inline-block; background: #dcfce7; color: #15803d; font-weight: 800; font-size: 11px; padding: 4px 12px; border-radius: 99px; margin-bottom: 6px; }
    h1 { margin: 4px 0; font-size: 22px; color: #1e1b4b; text-transform: uppercase; }
    .sub { margin: 2px 0; font-size: 12px; color: #475569; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 18px; }
    .row { margin: 6px 0; font-size: 14px; }
    .amt { margin-top: 12px; font-size: 19px; color: #15803d; font-weight: 800; }
    .qr { text-align: center; border: 1px dashed #6366f1; border-radius: 10px; padding: 12px; background: #eef2ff; font-family: monospace; font-size: 12px; font-weight: 700; color: #312e81; }
  </style>
</head>
<body>
  <div class="header">
    <div class="seal">✓ BURSARY VERIFIED OFFICIAL RECEIPT</div>
    <h1>${escapeHtml(displaySchool)}</h1>
    <p class="sub">Official Fee Payment &amp; Financial Clearance Receipt</p>
  </div>
  <div class="box">
    <div class="row"><strong>Receipt Number:</strong> <span style="font-family:monospace;color:#4f46e5;">${escapeHtml(r.receiptNumber)}</span></div>
    <div class="row"><strong>Fee / Category:</strong> ${escapeHtml(r.feeCategory)}</div>
    <div class="row"><strong>Student Name:</strong> ${escapeHtml(studentDisplayName)}</div>
    <div class="row"><strong>Matric / Admission No:</strong> ${escapeHtml(studentMatric)}</div>
    <div class="row"><strong>Session / Term:</strong> ${escapeHtml(r.academicSession || "Current Session")}</div>
    <div class="row"><strong>Date Issued:</strong> ${escapeHtml(formatDateTimeLabel(r.issuedAt))}</div>
    <div class="amt">Amount Paid: ${escapeHtml(formatNaira(r.amountKobo))}</div>
  </div>
  <div class="qr">QR Verification Token: ${escapeHtml(r.qrToken)}</div>
</body>
</html>`);
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 250);
  };

  const copyText = (text: string, label: string) => {
    if (!text) return;
    void navigator.clipboard.writeText(text);
    toast.success(`${label} copied: ${text}`);
  };

  const displayName =
    clearance?.student?.fullName || (isParent ? "Student Ward" : user?.fullName) || "Student";
  const displayAvatar =
    clearance?.student?.avatarUrl || (isParent ? null : user?.avatarUrl) || null;
  const displaySchoolName =
    clearance?.student?.schoolName || propSchoolName || user?.schoolName || "School";
  const displayLogo =
    clearance?.student?.schoolLogoUrl || propSchoolLogoUrl || null;
  const clearanceToken =
    clearance?.primaryClearanceToken || clearance?.clearanceToken || "";
  const totalInvoiced = Number(clearance?.totalInvoicedKobo ?? 0);
  const totalPaid = Number(clearance?.totalPaidKobo ?? 0);
  const totalBalance = Number(clearance?.totalOutstandingKobo ?? 0);

  return (
    <div className="space-y-6">
      {/* Live Digital Clearance Hero Card (1:1 with mobile StudentFeesScreen) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-950 p-5 sm:p-6 text-white shadow-md flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SchoolLogo logoUrl={displayLogo} name={displaySchoolName} size="md" className="ring-2 ring-white/30" />
              <UserAvatar avatarUrl={displayAvatar} name={displayName} size="md" className="ring-2 ring-white/30" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold truncate">{displayName}</h2>
                <p className="text-[11px] text-indigo-200 leading-snug">
                  {clearance?.student?.matricOrAdmissionNo || "Matric / Admission ID"} •{" "}
                  {clearance?.student?.departmentName || displaySchoolName} (
                  {clearance?.student?.level || "—"})
                </p>
              </div>
            </div>

            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold ${
                clearance?.isCleared
                  ? "bg-emerald-100 text-emerald-800"
                  : totalInvoiced === 0
                    ? "bg-slate-200 text-slate-700"
                    : "bg-amber-100 text-amber-800"
              }`}
            >
              {clearance?.isCleared ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : totalInvoiced === 0 ? (
                <Info className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {clearance?.isCleared
                ? "CLEARED"
                : totalInvoiced === 0
                  ? "NO FEES SET"
                  : "FEES DUE"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
            <div>
              <p className="text-[11px] text-indigo-200">Total Invoiced</p>
              <p className="text-base sm:text-lg font-extrabold mt-0.5">
                {loadingClearance ? "…" : formatNaira(totalInvoiced)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-indigo-200">Total Paid</p>
              <p className="text-base sm:text-lg font-extrabold text-emerald-300 mt-0.5">
                {loadingClearance ? "…" : formatNaira(totalPaid)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-indigo-200">Balance</p>
              <p
                className={`text-base sm:text-lg font-extrabold mt-0.5 ${
                  totalBalance > 0 ? "text-rose-300" : "text-emerald-300"
                }`}
              >
                {loadingClearance ? "…" : formatNaira(totalBalance)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-mono font-bold text-indigo-100 truncate">
              <QrCode className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
              Token: {clearanceToken || "GENERATING"}
            </span>
            {clearanceToken && (
              <button
                type="button"
                onClick={() => copyText(clearanceToken, "Clearance Token")}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[10px] font-bold hover:bg-white/25 cursor-pointer"
              >
                <Copy className="h-3 w-3" /> Copy Token
              </button>
            )}
          </div>
        </div>

        {/* Live Clearance QR Code Card */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col items-center justify-center text-center gap-2.5 text-xs shadow-xs">
          <div className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Student Fee Clearance QR
          </div>
          {clearanceToken ? (
            <>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white p-3">
                <QRCodeSVG value={clearanceToken} size={132} />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Scan by Bursary or Gate Control for instant fee clearance check.
              </p>
            </>
          ) : (
            <p className="text-slate-500 dark:text-slate-400 py-6">
              Clearance QR activates automatically once fee invoices are generated.
            </p>
          )}
        </div>
      </div>

      {/* Pending Online Payment Verification Recovery Banner */}
      {visiblePendingVerify && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs">
          <Clock className="h-5 w-5 text-amber-600 shrink-0" />
          <div className="flex-1 min-w-[180px]">
            <p className="font-extrabold text-amber-900 dark:text-amber-200">
              Pending Payment Verification (₦{visiblePendingVerify.amountNum.toLocaleString()})
            </p>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-mono mt-0.5">
              Ref: {visiblePendingVerify.reference}
            </p>
          </div>
          <button
            type="button"
            disabled={isPayingOnline}
            onClick={() =>
              void verifyPaymentWithRetry(
                visiblePendingVerify.invoiceId,
                visiblePendingVerify.reference,
                visiblePendingVerify.amountNum,
                1,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 font-bold text-white hover:bg-amber-500 disabled:opacity-60 cursor-pointer"
          >
            {isPayingOnline ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Verify Now
          </button>
          <button
            type="button"
            onClick={() => savePendingVerify(null)}
            className="rounded-lg p-1.5 text-amber-700 dark:text-amber-300 hover:bg-amber-200/50 cursor-pointer"
            aria-label="Dismiss pending verification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Invoices Header & Term Filter Pills */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            {isParent ? "Child Fee Invoices" : "Your Invoices"} ({filteredInvoices.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isParent
              ? "Once paid here or by the student, the fee is cleared immediately for both accounts"
              : isTertiary
                ? "Tuition, faculty workshop dues & departmental levies"
                : "Tuition, workshop dues & term school levies"}
          </p>
        </div>

        {availableTermOptions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {["ALL", ...availableTermOptions].map((termOpt) => {
              const active = selectedTermFilter === termOpt;
              return (
                <button
                  key={termOpt}
                  type="button"
                  onClick={() => setSelectedTermFilter(termOpt)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400"
                  }`}
                >
                  {termOpt === "ALL" ? "All Terms / Sessions" : termOpt}
                </button>
              );
            })}
          </div>
        )}

        {loadingInvoices ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
            Loading invoices...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-8 text-center space-y-1.5">
            <FileText className="mx-auto h-8 w-8 text-slate-400" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No Invoices Issued
            </p>
            <p className="text-xs text-slate-500">
              No fee invoices found for this class/level and term yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredInvoices.map((inv: any) => {
              const balanceKobo = Number(inv.balanceAmountKobo ?? inv.balanceKobo ?? 0);
              const feeItems: any[] = Array.isArray(inv.feeStructure?.feeItems)
                ? inv.feeStructure.feeItems
                : [];
              const pendingEv = Array.isArray(inv.evidences)
                ? inv.evidences.find((ev: any) => ev.status === "PENDING")
                : null;
              const rejectedEv = !pendingEv && Array.isArray(inv.evidences)
                ? inv.evidences.find((ev: any) => ev.status === "REJECTED")
                : null;

              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 text-xs space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                        {inv.feeStructure?.title || inv.title || "Academic Fee"}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Invoice #{inv.invoiceNumber} • {getInvoiceTermLabel(inv)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                        inv.status === "PAID"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : inv.status === "PARTIALLY_PAID"
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>

                  {/* Fee Line Items Breakdown */}
                  {feeItems.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
                      {feeItems.map((item: any) => (
                        <div key={item.id || item.name} className="flex items-center justify-between gap-3">
                          <span className="text-slate-600 dark:text-slate-300">
                            • {item.name}
                            {item.isOptional ? " (Optional)" : ""}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {formatNaira(item.amountKobo)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Total / Paid / Balance strip */}
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2.5 border border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[11px] text-slate-500">Total: </span>
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {formatNaira(inv.totalAmountKobo)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500">Paid: </span>
                      <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatNaira(inv.paidAmountKobo)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-slate-500">Balance: </span>
                      <span
                        className={`font-extrabold ${
                          balanceKobo > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {formatNaira(balanceKobo)}
                      </span>
                    </div>
                  </div>

                  {pendingEv && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      Bank transfer proof ({formatNaira(pendingEv.transferAmountKobo)}) submitted and awaiting Bursary confirmation.
                    </div>
                  )}

                  {rejectedEv && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      Last transfer proof rejected{rejectedEv.reviewNotes ? `: ${rejectedEv.reviewNotes}` : "."}
                    </div>
                  )}

                  {/* Invoice Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {balanceKobo > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleOpenPay(inv)}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 font-bold text-white shadow-xs transition cursor-pointer"
                      >
                        <CreditCard className="h-4 w-4" />
                        Pay Balance ({formatNaira(balanceKobo)})
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3.5 py-2 font-extrabold text-emerald-700 dark:text-emerald-300">
                        <CheckCheck className="h-4 w-4" />
                        Fully Cleared
                      </span>
                    )}

                    {Array.isArray(inv.receipts) && inv.receipts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(inv.receipts[0])}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-2 font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadReceiptPdf(inv.receipts[0])}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Save PDF
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Payment History & Official Receipts */}
      <div className="space-y-3 pt-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Payment History & Official Receipts ({allPaymentReceipts.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All verified payments made for this student across all channels
          </p>
        </div>

        {allPaymentReceipts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-6 text-center text-xs text-slate-500">
            No completed payments recorded for this filter yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {allPaymentReceipts.map(({ receipt: r, invoiceTitle, termLabel }) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                      {invoiceTitle}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Receipt #{r.receiptNumber} • {termLabel}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Paid on {formatDateTimeLabel(r.issuedAt)}
                    </p>
                  </div>
                  <span className="font-extrabold text-base text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatNaira(r.amountKobo)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveReceipt(r)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadReceiptPdf(r)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3 py-2 font-bold text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download / Save PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Unified Pay Academic Fee Modal (Online Paystack & Bank Transfer) */}
      <ModalDialog
        open={isPayModalOpen && Boolean(selectedInvoice)}
        onClose={() => setIsPayModalOpen(false)}
        title="Pay Academic Fee"
        subtitle={selectedInvoice?.feeStructure?.title || selectedInvoice?.title || "School Fee"}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setPayMode("ONLINE")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 font-bold transition cursor-pointer ${
                payMode === "ONLINE"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Online (Paystack)
            </button>
            <button
              type="button"
              onClick={() => setPayMode("TRANSFER")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 font-bold transition cursor-pointer ${
                payMode === "TRANSFER"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Repeat className="h-4 w-4" />
              Bank Transfer
            </button>
          </div>

          {payMode === "ONLINE" ? (
            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Amount to Pay in Naira (₦)
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  max={
                    selectedInvoice
                      ? Number(selectedInvoice.balanceAmountKobo ?? selectedInvoice.totalAmountKobo ?? 0) / 100
                      : undefined
                  }
                  value={onlineAmountNaira}
                  onChange={(e) => setOnlineAmountNaira(e.target.value)}
                  placeholder="e.g. 50000"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono font-bold text-sm"
                />
              </div>

              {platformFeeNaira > 0 && enteredFeeNaira > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>School Fee</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      ₦{enteredFeeNaira.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>Platform Convenience Fee</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      + ₦{platformFeeNaira.toLocaleString()}
                    </span>
                  </div>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex items-center justify-between">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      Total (excl. Paystack gateway fee)
                    </span>
                    <span className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                      ₦{totalOnlineNaira.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 text-amber-800 dark:text-amber-200">
                <Zap className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Instant Receipt &amp; Clearance • Auto-confirmed via Paystack gateway</span>
              </div>

              <button
                type="button"
                disabled={isPayingOnline || totalOnlineNaira <= 0}
                onClick={() => void handleOnlinePaystackSubmit()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 font-extrabold text-white disabled:opacity-50 cursor-pointer"
              >
                {isPayingOnline ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing Payment...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Pay ₦{totalOnlineNaira.toLocaleString()} with Paystack
                  </>
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitProof} className="space-y-3">
              {/* Official School Account Card */}
              <div className="rounded-2xl border-2 border-indigo-400/60 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-1.5">
                <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  Pay to Official Institution Account:
                </p>
                {defaultAccount ? (
                  <>
                    <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {defaultAccount.bankName}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-lg font-extrabold tracking-wider text-indigo-700 dark:text-indigo-300">
                        {defaultAccount.accountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(defaultAccount.accountNumber, "Account Number")}
                        className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Name: {defaultAccount.accountName}
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Contact the School Bursar for official transfer account details.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Payer Full Name *
                </label>
                <input
                  required
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="e.g. Eze Ngozi Nnamdi"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Amount Transferred (₦) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    step="1"
                    value={transferAmountNaira}
                    onChange={(e) => setTransferAmountNaira(e.target.value)}
                    placeholder="e.g. 35000"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Your Bank (Optional)
                  </label>
                  <input
                    value={payerBank}
                    onChange={(e) => setPayerBank(e.target.value)}
                    placeholder="e.g. Access / OPay / GTBank"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Upload Transfer Teller / Screenshot (Image or PDF)
                </label>
                <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 px-4 py-3 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 cursor-pointer">
                  <Camera className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {proofFile ? proofFile.name : "Click to select Transfer Receipt Image / PDF"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleProofFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Transfer Reference / Notes (Optional)
                </label>
                <input
                  value={proofNotes}
                  onChange={(e) => setProofNotes(e.target.value)}
                  placeholder="Session reference or teller ID"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingProof}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 py-3 font-extrabold text-white disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingProof ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    Submit Proof to Bursary
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </ModalDialog>

      {/* Official Digital Receipt Modal (1:1 with mobile Digital Receipt View) */}
      <ModalDialog
        open={Boolean(activeReceipt)}
        onClose={() => setActiveReceipt(null)}
        title="Official Digital Receipt"
        subtitle="Verifiable Campus Financial Clearance Slip"
        maxWidthClass="max-w-md"
      >
        {activeReceipt && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex flex-col items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
                  <Award className="h-3.5 w-3.5" />
                  BURSARY VERIFIED
                </span>
                <p className="text-base font-extrabold text-slate-900 dark:text-white mt-1 text-center">
                  {activeReceipt.feeCategory}
                </p>
                <p className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                  Receipt #{activeReceipt.receiptNumber}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Payer:</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {activeReceipt.payerFullName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Matric / ID:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeReceipt.payerMatricOrAdmissionNo || "N/A"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Session:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {activeReceipt.academicSession || "Current Session"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Date Issued:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {formatDateTimeLabel(activeReceipt.issuedAt)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 font-bold">Amount Paid:</span>
                  <span className="font-extrabold text-base text-emerald-600 dark:text-emerald-400">
                    {formatNaira(activeReceipt.amountKobo)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/30 p-3 text-center">
                {activeReceipt.qrToken && (
                  <div className="rounded-xl bg-white p-2">
                    <QRCodeSVG value={activeReceipt.qrToken} size={96} />
                  </div>
                )}
                <p className="font-mono text-[11px] font-bold text-indigo-900 dark:text-indigo-200 break-all">
                  QR Verification Token: {activeReceipt.qrToken}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadReceiptPdf(activeReceipt)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 py-2.5 font-bold text-white cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="rounded-xl bg-slate-600 hover:bg-slate-500 px-5 py-2.5 font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
