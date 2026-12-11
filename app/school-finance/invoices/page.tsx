"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { toast } from "sonner";
import {
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Printer,
  Receipt,
  Search,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { extractWebApiError, WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getTodayIsoDate } from "@/lib/utils/format";

function formatNaira(kobo?: number | null): string {
  return `₦${Number((kobo || 0) / 100).toLocaleString()}`;
}

/** Validates a date-paid filter bound (no future dates, From <= To). */
function updateBoundedFilterDate(
  val: string,
  bound: "from" | "to",
  otherBoundValue: string,
  setter: (next: string) => void,
) {
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    if (val > getTodayIsoDate()) {
      toast.error("Filter date cannot be in the future.");
      return;
    }
    if (bound === "from" && otherBoundValue && val > otherBoundValue) {
      toast.error("Start date cannot be later than end date.");
      return;
    }
    if (bound === "to" && otherBoundValue && val < otherBoundValue) {
      toast.error("End date cannot be earlier than start date.");
      return;
    }
  }
  setter(val);
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openClassPaymentReportWindow(report: any, periodLabel?: string) {
  const isPaid = report.paymentStatus === "PAID";
  const isHalf = report.paymentStatus === "PARTIALLY_PAID";
  const statusTitle = isPaid
    ? "Fully Paid Students List"
    : isHalf
      ? "Half / Part-Paid Students List"
      : "Unpaid Students List";
  const badgeColor = isPaid ? "#047857" : isHalf ? "#b45309" : "#b91c1c";
  const badgeBg = isPaid ? "#dcfce7" : isHalf ? "#fef3c7" : "#fee2e2";
  const schoolName = report.school?.name || "Institution Bursary";
  const primaryColor = report.school?.primaryColor || "#312e81";

  const rowsHtml = (report.rows || [])
    .map(
      (r: any, idx: number) => `
      <tr>
        <td style="text-align:center;color:#64748b;">${idx + 1}</td>
        <td>
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(r.fullName)}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(r.feeTitle)}</div>
        </td>
        <td style="font-family:monospace;font-size:11px;color:#334155;">${escapeHtml(r.uniqueId)}</td>
        <td style="text-align:right;">${escapeHtml(formatNaira(r.totalAmountKobo))}</td>
        <td style="text-align:right;color:#047857;font-weight:700;">${escapeHtml(formatNaira(r.paidAmountKobo))}</td>
        <td style="text-align:right;color:${r.balanceAmountKobo > 0 ? "#b91c1c" : "#047857"};font-weight:700;">${escapeHtml(formatNaira(r.balanceAmountKobo))}</td>
        <td>${r.lastPaidAt ? escapeHtml(new Date(r.lastPaidAt).toLocaleDateString()) : "—"}${r.lastChannel ? `<div style="font-size:10px;color:#64748b;">${escapeHtml(r.lastChannel)}</div>` : ""}</td>
        <td style="text-align:center;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;background:${badgeBg};color:${badgeColor};">${isPaid ? "PAID" : isHalf ? "HALF PAID" : "UNPAID"}</span></td>
      </tr>`,
    )
    .join("");

  const win = window.open("", "_blank", "width=920,height=900");
  if (!win) {
    toast.error("Please allow popups to print the class payment list PDF.");
    return;
  }
  win.document.open();
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.schoolClass?.name)} · ${escapeHtml(statusTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 20px; font-size: 12px; }
    .header { background: ${escapeHtml(primaryColor)}; color: #fff; padding: 16px 20px; border-radius: 12px; display: flex; justify-content: space-between; align-items: center; }
    .school { font-size: 18px; font-weight: 800; margin: 0; }
    .sub { font-size: 12px; opacity: 0.9; margin-top: 4px; }
    .badge { background: ${badgeBg}; color: ${badgeColor}; padding: 6px 12px; border-radius: 999px; font-weight: 800; font-size: 11px; }
    .kpis { display: flex; gap: 10px; margin: 14px 0 18px; }
    .kpi { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .kpi-lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 15px; font-weight: 800; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; }
    th { background: #f1f5f9; text-align: left; padding: 8px; font-size: 11px; font-weight: 800; border-bottom: 2px solid #cbd5e1; }
    td { padding: 8px; border-bottom: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="school">${escapeHtml(schoolName)}</div>
      <div class="sub">${escapeHtml(report.schoolClass?.name)} — ${escapeHtml(statusTitle)}</div>
      ${periodLabel ? `<div class="sub">${escapeHtml(periodLabel)}</div>` : ""}
    </div>
    <div class="badge">${isPaid ? "FULLY PAID" : isHalf ? "HALF PAID" : "UNPAID"}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-lbl">Students</div><div class="kpi-val">${report.summary?.count ?? 0} / ${report.summary?.totalStudentsInClass ?? 0}</div></div>
    <div class="kpi"><div class="kpi-lbl">Total Billed</div><div class="kpi-val">${escapeHtml(formatNaira(report.summary?.totalInvoicedKobo))}</div></div>
    <div class="kpi"><div class="kpi-lbl">Total Paid</div><div class="kpi-val" style="color:#047857;">${escapeHtml(formatNaira(report.summary?.totalPaidKobo))}</div></div>
    <div class="kpi"><div class="kpi-lbl">Total Balance</div><div class="kpi-val" style="color:#b91c1c;">${escapeHtml(formatNaira(report.summary?.totalBalanceKobo))}</div></div>
  </div>
  <table>
    <thead><tr><th style="width:32px;text-align:center;">S/N</th><th>Student & Fee</th><th>Unique ID</th><th style="text-align:right;">Total</th><th style="text-align:right;">Paid</th><th style="text-align:right;">Balance</th><th>Date Paid</th><th style="text-align:center;">Status</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export default function SchoolFinanceInvoicesPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const schoolId = user?.schoolId || "";

  const [tab, setTab] = useState<"INVOICES" | "RECEIPTS" | "WALK_IN">("INVOICES");

  // Invoices filters (matching mobile store)
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatus, setInvoiceStatus] = useState<"ALL" | "PAID" | "HALF_PAID" | "UNPAID">("ALL");
  const [invoiceClassId, setInvoiceClassId] = useState("ALL");
  const [invoiceDateFrom, setInvoiceDateFrom] = useState("");
  const [invoiceDateTo, setInvoiceDateTo] = useState("");
  const [showPdfPanel, setShowPdfPanel] = useState(true);
  const [exportingPdfKey, setExportingPdfKey] = useState<string | null>(null);

  // Session / term filter (shared by invoices, receipts and the class PDF lists)
  const [sessionId, setSessionId] = useState("ALL");
  const [termId, setTermId] = useState("ALL");

  // Receipts filters
  const [receiptSearch, setReceiptSearch] = useState("");
  const [receiptChannel, setReceiptChannel] = useState("ALL");
  const [receiptClassId, setReceiptClassId] = useState("ALL");
  const [receiptDateFrom, setReceiptDateFrom] = useState("");
  const [receiptDateTo, setReceiptDateTo] = useState("");

  // Walk-in Counter state
  const [walkInInvoiceId, setWalkInInvoiceId] = useState("");
  const [walkInAmountNaira, setWalkInAmountNaira] = useState("");
  const [walkInChannel, setWalkInChannel] = useState<"CASH" | "POS" | "BANK_TRANSFER">("CASH");
  const [walkInPosRef, setWalkInPosRef] = useState("");
  const [walkInTellerNo, setWalkInTellerNo] = useState("");
  const [walkInNotes, setWalkInNotes] = useState("");
  const [recordingWalkIn, setRecordingWalkIn] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any | null>(null);

  const { data: configOptions } = useQuery({
    queryKey: ["web", "finance", "config-options"],
    queryFn: () => schoolFinanceApi.configOptions(),
  });

  const {
    data: invoicesRes,
    isLoading: loadingInvoices,
    refetch: refetchInvoices,
  } = useQuery({
    queryKey: [
      "web",
      "finance",
      "invoices",
      invoiceSearch,
      invoiceStatus,
      invoiceClassId,
      invoiceDateFrom,
      invoiceDateTo,
      sessionId,
      termId,
    ],
    queryFn: () =>
      schoolFinanceApi.invoices({
        search: invoiceSearch.trim() || undefined,
        sessionId: sessionId === "ALL" ? undefined : sessionId,
        termId: termId === "ALL" ? undefined : termId,
        status: invoiceStatus === "ALL" ? undefined : invoiceStatus,
        classId: invoiceClassId === "ALL" ? undefined : invoiceClassId,
        paidDateFrom: invoiceDateFrom || undefined,
        paidDateTo: invoiceDateTo || undefined,
        limit: 100,
      }),
  });

  const {
    data: receiptsRes,
    isLoading: loadingReceipts,
    refetch: refetchReceipts,
  } = useQuery({
    queryKey: [
      "web",
      "finance",
      "receipts",
      receiptSearch,
      receiptChannel,
      receiptClassId,
      receiptDateFrom,
      receiptDateTo,
      sessionId,
      termId,
    ],
    queryFn: () =>
      schoolFinanceApi.receipts({
        search: receiptSearch.trim() || undefined,
        sessionId: sessionId === "ALL" ? undefined : sessionId,
        termId: termId === "ALL" ? undefined : termId,
        channel: receiptChannel === "ALL" ? undefined : receiptChannel,
        classId: receiptClassId === "ALL" ? undefined : receiptClassId,
        paidDateFrom: receiptDateFrom || undefined,
        paidDateTo: receiptDateTo || undefined,
        limit: 100,
      }),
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

  const invoices: any[] = invoicesRes?.invoices || [];
  const receipts: any[] = receiptsRes?.receipts || [];
  const classesList: any[] = configOptions?.classes || [];
  const sessionsList: any[] = configOptions?.sessions || [];
  const selectedSession = sessionsList.find((ss: any) => ss.id === sessionId) || null;
  const termsList: any[] = selectedSession?.terms || [];
  const selectedTerm = termsList.find((t: any) => t.id === termId) || null;
  const periodLabel = selectedSession
    ? `${selectedSession.name} session${selectedTerm ? ` · ${selectedTerm.name}` : " · All terms"}`
    : "";

  const sessionTermSelects = (
    <>
      <select
        value={sessionId}
        onChange={(e) => {
          setSessionId(e.target.value);
          setTermId("ALL");
        }}
        title="School session"
        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
      >
        <option value="ALL">All sessions</option>
        {sessionsList.map((ss: any) => (
          <option key={ss.id} value={ss.id}>
            {ss.name}
            {ss.isCurrent ? " (current)" : ""}
          </option>
        ))}
      </select>
      <select
        value={termId}
        onChange={(e) => setTermId(e.target.value)}
        disabled={!selectedSession}
        title={selectedSession ? "Term" : "Pick a session first"}
        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold disabled:opacity-60"
      >
        <option value="ALL">{selectedSession ? "All terms" : "All terms (pick a session first)"}</option>
        {termsList.map((t: any) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {t.isCurrent ? " (current)" : ""}
          </option>
        ))}
      </select>
    </>
  );

  const handleExportClassPdf = async (
    classId: string,
    className: string,
    paymentStatus: "PAID" | "PARTIALLY_PAID" | "UNPAID",
  ) => {
    const busyKey = `${classId}:${paymentStatus}`;
    if (exportingPdfKey) return;
    setExportingPdfKey(busyKey);
    try {
      const report = await schoolFinanceApi.classPaymentReport(classId, {
        paymentStatus,
        paidDateFrom: paymentStatus === "UNPAID" ? undefined : invoiceDateFrom || undefined,
        paidDateTo: paymentStatus === "UNPAID" ? undefined : invoiceDateTo || undefined,
        search: invoiceSearch.trim() || undefined,
        sessionId: sessionId === "ALL" ? undefined : sessionId,
        termId: termId === "ALL" ? undefined : termId,
      });
      if (!report?.rows?.length) {
        toast.info(`No matching ${paymentStatus.toLowerCase().replace("_", " ")} students found in ${className}.`);
        return;
      }
      openClassPaymentReportWindow(report, periodLabel);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setExportingPdfKey(null);
    }
  };

  const handleRecordWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInInvoiceId.trim() || !walkInAmountNaira.trim() || recordingWalkIn) {
      toast.error("Please enter Invoice ID/Number and Naira amount.");
      return;
    }
    const amt = parseFloat(walkInAmountNaira);
    if (Number.isNaN(amt) || amt <= 0) {
      toast.error("Enter a valid Naira amount.");
      return;
    }
    setRecordingWalkIn(true);
    try {
      const res = await schoolFinanceApi.recordWalkIn({
        invoiceId: walkInInvoiceId.trim(),
        amountKobo: Math.round(amt * 100),
        channel: walkInChannel,
        posTerminalRef: walkInPosRef.trim() || undefined,
        bankTellerNo: walkInTellerNo.trim() || undefined,
        notes: walkInNotes.trim() || undefined,
      });
      setLastReceipt(res.receipt || res);
      toast.success(
        `Payment recorded! Receipt #${res.receipt?.receiptNumber || "ISSUED"} generated.`,
      );
      setWalkInInvoiceId("");
      setWalkInNotes("");
      setWalkInPosRef("");
      setWalkInTellerNo("");
      await Promise.all([refetchInvoices(), refetchReceipts()]);
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setRecordingWalkIn(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-finance"
        eyebrow="Student Ledger & Counter Collections"
        title="Invoices, Receipts & Walk-In Counter"
        subtitle="Filter invoices by class, status, or date paid, export Paid/Half-Paid/Unpaid class PDFs, record Cash/POS payments & audit receipts."
      />

      {/* 3-Tab Switcher */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setTab("INVOICES")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "INVOICES" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <Receipt className="h-3.5 w-3.5" /> Invoices & Debtors ({invoicesRes?.total ?? invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("RECEIPTS")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "RECEIPTS" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <FileText className="h-3.5 w-3.5" /> Receipts & Audit ({receiptsRes?.total ?? receipts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("WALK_IN")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
            tab === "WALK_IN" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <Banknote className="h-3.5 w-3.5" /> Cash & POS Counter
        </button>
      </div>

      {/* TAB 1: STUDENT INVOICES & DEBTORS + CLASS PDF EXPORTS */}
      {tab === "INVOICES" && (
        <div className="space-y-4 text-xs">
          {/* Status, Class, Date Paid & Search Filter Bar */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: "ALL", label: "All Invoices" },
                  { key: "PAID", label: "Fully Paid" },
                  { key: "HALF_PAID", label: "Half / Part-Paid" },
                  { key: "UNPAID", label: "Unpaid" },
                ] as const
              ).map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setInvoiceStatus(st.key)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    invoiceStatus === st.key
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Search student name, unique ID (STU-... / KCL/...), or invoice #..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2"
                />
              </div>
              <select
                value={invoiceClassId}
                onChange={(e) => setInvoiceClassId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="ALL">All Classes</option>
                {classesList.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {sessionTermSelects}
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="date"
                  max={
                    invoiceDateTo && invoiceDateTo < getTodayIsoDate()
                      ? invoiceDateTo
                      : getTodayIsoDate()
                  }
                  value={invoiceDateFrom}
                  onChange={(e) =>
                    updateBoundedFilterDate(
                      e.target.value,
                      "from",
                      invoiceDateTo,
                      setInvoiceDateFrom,
                    )
                  }
                  title="Date Paid From"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2"
                />
                <input
                  type="date"
                  min={invoiceDateFrom || undefined}
                  max={getTodayIsoDate()}
                  value={invoiceDateTo}
                  onChange={(e) =>
                    updateBoundedFilterDate(
                      e.target.value,
                      "to",
                      invoiceDateFrom,
                      setInvoiceDateTo,
                    )
                  }
                  title="Date Paid To"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2"
                />
                {(invoiceDateFrom || invoiceDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setInvoiceDateFrom("");
                      setInvoiceDateTo("");
                    }}
                    className="rounded-lg bg-rose-50 p-1.5 text-rose-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Export Class Payment Lists (PDF) Panel */}
          {classesList.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
              <button
                type="button"
                onClick={() => setShowPdfPanel((v) => !v)}
                className="flex w-full items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <h3 className="text-sm font-extrabold">Export Class Payment Lists (PDF)</h3>
                  <p className="text-[11px] text-slate-500">
                    Separate printable Fully Paid, Half Paid & Unpaid PDF lists for each class
                  </p>
                </div>
                {showPdfPanel ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showPdfPanel && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 pt-1">
                  {classesList
                    .filter((c: any) => invoiceClassId === "ALL" || c.id === invoiceClassId)
                    .map((cls: any) => {
                      const stats = cls.invoiceStats;
                      return (
                        <div
                          key={cls.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5"
                        >
                          <div>
                            <p className="font-extrabold">{cls.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {cls.department?.name || "General"}
                              {stats
                                ? ` · Paid: ${stats.paidCount} | Half: ${stats.halfPaidCount} | Unpaid: ${stats.unpaidCount}`
                                : ""}
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={Boolean(exportingPdfKey)}
                              onClick={() => handleExportClassPdf(cls.id, cls.name, "PAID")}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 text-[10.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            >
                              <Printer className="h-3 w-3" /> Paid PDF
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(exportingPdfKey)}
                              onClick={() =>
                                handleExportClassPdf(cls.id, cls.name, "PARTIALLY_PAID")
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 py-1.5 text-[10.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            >
                              <Printer className="h-3 w-3" /> Half PDF
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(exportingPdfKey)}
                              onClick={() => handleExportClassPdf(cls.id, cls.name, "UNPAID")}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 py-1.5 text-[10.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                            >
                              <Printer className="h-3 w-3" /> Unpaid PDF
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Invoices Table */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
            {loadingInvoices ? (
              <p className="p-6 text-slate-500">Loading student invoices...</p>
            ) : invoices.length === 0 ? (
              <p className="p-8 text-center text-slate-500">
                No invoices match your filters (session, term, class, payment status, date paid or search).
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="p-3.5">Student</th>
                      <th className="p-3.5">Invoice # / Fee</th>
                      <th className="p-3.5">Total</th>
                      <th className="p-3.5">Paid</th>
                      <th className="p-3.5">Balance</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invoices.map((inv: any) => {
                      const isCleared = inv.status === "PAID" || (inv.balanceAmountKobo ?? 0) <= 0;
                      const isHalf = !isCleared && (inv.paidAmountKobo ?? 0) > 0;
                      const className =
                        inv.student?.studentProfile?.schoolClass?.name ||
                        inv.student?.schoolClass?.name ||
                        inv.student?.studentProfile?.level ||
                        "";
                      const uniqueId =
                        inv.student?.studentProfile?.matricOrAdmissionNo ||
                        inv.student?.loginId ||
                        inv.student?.studentCode ||
                        "";
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="p-3.5">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar
                                avatarUrl={inv.student?.avatarUrl}
                                name={inv.student?.fullName || "Student"}
                                size="sm"
                              />
                              <div>
                                <p className="font-bold">{inv.student?.fullName || "Student"}</p>
                                <p className="text-[11px] text-slate-400">
                                  {uniqueId}
                                  {className ? ` · ${className}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <p className="font-mono font-bold">{inv.invoiceNumber}</p>
                            <p className="text-[11px] text-slate-500">{inv.feeStructure?.title || inv.title}</p>
                          </td>
                          <td className="p-3.5 font-bold">{formatNaira(inv.totalAmountKobo)}</td>
                          <td className="p-3.5 font-bold text-emerald-600">{formatNaira(inv.paidAmountKobo)}</td>
                          <td className={`p-3.5 font-bold ${(inv.balanceAmountKobo ?? 0) > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                            {formatNaira(inv.balanceAmountKobo)}
                          </td>
                          <td className="p-3.5">
                            <StatusBadge
                              status={isCleared ? "CLEARED" : isHalf ? "HALF PAID" : "UNPAID"}
                              variant={isCleared ? "emerald" : isHalf ? "amber" : "rose"}
                            />
                          </td>
                          <td className="p-3.5 text-right">
                            {!isCleared && (
                              <button
                                type="button"
                                onClick={() => {
                                  setWalkInInvoiceId(inv.invoiceNumber || inv.id);
                                  setWalkInAmountNaira(String((inv.balanceAmountKobo ?? 0) / 100));
                                  setTab("WALK_IN");
                                }}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                              >
                                Record Walk-In
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RECEIPTS & AUDIT LOG */}
      {tab === "RECEIPTS" && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "PAYSTACK", "BANK_TRANSFER", "CASH", "POS"] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setReceiptChannel(ch)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                    receiptChannel === ch
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {ch.replace(/_/g, " ")}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder="Search by receipt #, student name, or unique ID..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2"
                />
              </div>
              <select
                value={receiptClassId}
                onChange={(e) => setReceiptClassId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="ALL">All Classes</option>
                {classesList.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {sessionTermSelects}
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="date"
                  max={
                    receiptDateTo && receiptDateTo < getTodayIsoDate()
                      ? receiptDateTo
                      : getTodayIsoDate()
                  }
                  value={receiptDateFrom}
                  onChange={(e) =>
                    updateBoundedFilterDate(
                      e.target.value,
                      "from",
                      receiptDateTo,
                      setReceiptDateFrom,
                    )
                  }
                  title="Receipt Date From"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2"
                />
                <input
                  type="date"
                  min={receiptDateFrom || undefined}
                  max={getTodayIsoDate()}
                  value={receiptDateTo}
                  onChange={(e) =>
                    updateBoundedFilterDate(
                      e.target.value,
                      "to",
                      receiptDateFrom,
                      setReceiptDateTo,
                    )
                  }
                  title="Receipt Date To"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2"
                />
                {(receiptDateFrom || receiptDateTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptDateFrom("");
                      setReceiptDateTo("");
                    }}
                    className="rounded-lg bg-rose-50 p-1.5 text-rose-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {loadingReceipts ? (
            <p className="text-slate-500">Loading transaction receipts...</p>
          ) : receipts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-slate-500">
              No receipts match your filters (session, term, class, channel, date paid or search).
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {receipts.map((rcp: any) => {
                const studentClassName =
                  rcp.student?.studentProfile?.schoolClass?.name ||
                  rcp.student?.schoolClass?.name ||
                  rcp.student?.studentProfile?.level ||
                  "";
                const uniqueId =
                  rcp.student?.studentProfile?.matricOrAdmissionNo ||
                  rcp.student?.loginId ||
                  rcp.student?.studentCode ||
                  "";
                const paidAt = rcp.payment?.paidAt || rcp.issuedAt;
                return (
                  <div
                    key={rcp.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          avatarUrl={rcp.student?.avatarUrl}
                          name={rcp.student?.fullName || rcp.payerFullName || "Student"}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-mono font-extrabold text-emerald-600">{rcp.receiptNumber}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {rcp.student?.fullName || rcp.payerFullName}
                            {uniqueId ? ` (${uniqueId})` : ""}
                            {studentClassName ? ` · ${studentClassName}` : ""}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={rcp.payment?.channel || "ONLINE"} variant="indigo" />
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Amount Paid</span>
                        <strong className="text-emerald-600 text-sm">{formatNaira(rcp.amountKobo)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Purpose</span>
                        <strong>{rcp.feeCategory || "Tuition & Fees"}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Recorded By</span>
                        <span>{rcp.payment?.recordedBy?.fullName || "Self-Service Paystack"}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">
                        Paid: {paidAt ? new Date(paidAt).toLocaleString() : "—"}
                      </span>
                      <span className="font-extrabold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> VERIFIED
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BURSARY WALK-IN PAYMENT COUNTER */}
      {tab === "WALK_IN" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={handleRecordWalkIn}
            className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-4"
          >
            <div>
              <h2 className="text-base font-extrabold">Bursary Walk-in Payment Counter</h2>
              <p className="text-slate-500">
                Record direct Cash, POS, or Bank Teller payments for students at the Bursary.
              </p>
            </div>

            <div>
              <label className="font-bold">Student Invoice ID / Number *</label>
              <input
                required
                value={walkInInvoiceId}
                onChange={(e) => setWalkInInvoiceId(e.target.value)}
                placeholder="e.g. INV-FUTO-2026-0001-TUITION"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono"
              />
            </div>

            <div>
              <label className="font-bold">Payment Channel *</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(["CASH", "POS", "BANK_TRANSFER"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setWalkInChannel(ch)}
                    className={`rounded-xl px-4 py-2 font-bold cursor-pointer ${
                      walkInChannel === ch
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    }`}
                  >
                    {ch.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="font-bold">Amount in Naira (₦) *</label>
              <input
                required
                type="number"
                step="0.01"
                value={walkInAmountNaira}
                onChange={(e) => setWalkInAmountNaira(e.target.value)}
                placeholder="e.g. 50000"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono font-bold"
              />
            </div>

            {walkInChannel === "POS" && (
              <div>
                <label className="font-bold">POS Terminal Ref / Slip No</label>
                <input
                  value={walkInPosRef}
                  onChange={(e) => setWalkInPosRef(e.target.value)}
                  placeholder="e.g. POS-TERM-49102"
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono"
                />
              </div>
            )}

            {walkInChannel === "BANK_TRANSFER" && (
              <div>
                <label className="font-bold">Bank Teller / Session ID</label>
                <input
                  value={walkInTellerNo}
                  onChange={(e) => setWalkInTellerNo(e.target.value)}
                  placeholder="e.g. TEL-FIRSTBANK-99120"
                  className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono"
                />
              </div>
            )}

            <div>
              <label className="font-bold">Bursary Ledger Notes</label>
              <textarea
                rows={3}
                value={walkInNotes}
                onChange={(e) => setWalkInNotes(e.target.value)}
                placeholder="e.g. Paid at Senate Bursary Counter"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
              />
            </div>

            <button
              type="submit"
              disabled={recordingWalkIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 py-3 font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {recordingWalkIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {recordingWalkIn ? "Recording..." : "Record Payment & Issue Receipt"}
            </button>
          </form>

          <div className="lg:col-span-5 space-y-4">
            {lastReceipt && (
              <div className="rounded-2xl border border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-2">
                <p className="font-extrabold text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <Receipt className="h-4 w-4" />
                  Receipt Issued: {lastReceipt.receiptNumber}
                </p>
                <p className="font-mono text-emerald-800 dark:text-emerald-200">
                  QR Token: {lastReceipt.qrToken} · {formatNaira(lastReceipt.amountKobo)}
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5">
              <h3 className="text-sm font-extrabold">Quick-Pick Unpaid / Half-Paid Invoices</h3>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {invoices
                  .filter((i: any) => i.status !== "PAID" && (i.balanceAmountKobo ?? 0) > 0)
                  .slice(0, 12)
                  .map((inv: any) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => {
                        setWalkInInvoiceId(inv.invoiceNumber || inv.id);
                        setWalkInAmountNaira(String((inv.balanceAmountKobo ?? 0) / 100));
                      }}
                      className="w-full py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1 rounded-lg cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{inv.student?.fullName || "Student"}</p>
                        <p className="font-mono text-[11px] text-slate-400 truncate">
                          {inv.invoiceNumber}
                        </p>
                      </div>
                      <span className="font-bold text-rose-600 shrink-0">
                        Bal: {formatNaira(inv.balanceAmountKobo)}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
