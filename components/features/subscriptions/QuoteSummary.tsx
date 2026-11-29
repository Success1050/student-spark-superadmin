"use client";

import { Calculator } from "lucide-react";
import type { SubscriptionTier, TierQuote } from "@/lib/types/super-admin";
import { formatNaira } from "@/lib/utils/format";

/** Backend breakdowns use "N500" and " x "; show them with the naira sign and a times sign. */
export function formatBreakdown(text?: string | null): string {
  return String(text || "")
    .replace(/\bN(?=\d)/g, "₦")
    .replace(/ x /g, " × ");
}

export function isPerStudentTier(t?: Pick<SubscriptionTier, "pricingModel"> | null) {
  return t?.pricingModel === "PER_STUDENT_TERM";
}

/** "₦500 / student / term · min 50 students" for per-term tiers. */
export function perTermPriceLabel(
  t: Pick<SubscriptionTier, "pricePerStudentPerTermNaira" | "minBillableStudents">,
) {
  const min = Number(t.minBillableStudents || 0);
  return `${formatNaira(t.pricePerStudentPerTermNaira || 0)} / student / term${
    min > 0 ? ` · min ${min.toLocaleString()} students` : ""
  }`;
}

/** Compact read-out of a price quote from GET /subscriptions/tiers/:id/quote. */
export function QuoteSummary({
  quote,
  loading,
  error,
}: {
  quote?: TierQuote;
  loading?: boolean;
  error?: boolean;
}) {
  return (
    <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-3 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-indigo-800 dark:text-indigo-200">
          <Calculator className="h-3.5 w-3.5" /> Price quote
        </span>
        {quote && !loading && (
          <span className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
            {formatNaira(quote.amountNaira)}
          </span>
        )}
      </div>
      {loading ? (
        <p className="text-slate-500">Working out the price…</p>
      ) : error ? (
        <p className="text-rose-600">Couldn&apos;t load a quote. You can still type the amount.</p>
      ) : quote ? (
        <>
          <p className="text-slate-700 dark:text-slate-300">{formatBreakdown(quote.breakdown)}</p>
          <p className="text-[11px] text-slate-500">
            {quote.students.toLocaleString()} students on record
            {quote.durationDays ? ` · covers ${quote.durationDays} days` : ""}
          </p>
        </>
      ) : null}
    </div>
  );
}
