"use client";

import React, { useMemo } from "react";
import { Download, ExternalLink, Printer, X } from "lucide-react";
import {
  buildReportCardHtml,
  printReportCardHtml,
  type StudentReportCardPayload,
} from "@/lib/utils/report-card-html";

interface ReportCardPreviewModalProps {
  reportCard: StudentReportCardPayload | null;
  onClose: () => void;
}

export function ReportCardPreviewModal({
  reportCard,
  onClose,
}: ReportCardPreviewModalProps) {
  const html = useMemo(
    () => (reportCard ? buildReportCardHtml(reportCard) : ""),
    [reportCard],
  );

  if (!reportCard) return null;

  const handleOpenPrintWindow = () => {
    printReportCardHtml(html);
  };

  const handleOpenInTab = () => {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = [
      reportCard.student?.fullName,
      reportCard.schoolClass?.name,
      reportCard.term?.name,
      "Report_Card",
    ]
      .filter(Boolean)
      .join("_")
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `${safeName}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50 dark:bg-slate-950">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              Official Student Report Card · {reportCard.student?.fullName}
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              {reportCard.school?.name} · {reportCard.schoolClass?.name} ·{" "}
              {reportCard.term?.name} ({reportCard.term?.sessionName})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenInTab}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              New Tab
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Save Sheet
            </button>
            <button
              type="button"
              onClick={handleOpenPrintWindow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close Report Card"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-200/70 dark:bg-slate-950 p-3 sm:p-5 overflow-hidden">
          <iframe
            srcDoc={html}
            title={`Official Report Card - ${reportCard.student?.fullName}`}
            className="h-[74vh] w-full rounded-2xl border border-slate-300 dark:border-slate-700 bg-white shadow-md"
          />
        </div>
      </div>
    </div>
  );
}
