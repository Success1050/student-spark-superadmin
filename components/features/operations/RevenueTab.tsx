"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Coins, CreditCard, Download, Landmark, TrendingUp, Wallet } from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import type { AnalyticsRange } from "@/lib/types/super-admin";
import {
  exportRowsToCsv,
  formatDateTime,
  formatNairaFromKobo,
} from "@/lib/utils/format";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

type StreamFilter =
  | "ALL"
  | "SPARK_CREDITS"
  | "PERSONAL_SUBSCRIPTION"
  | "SUBSCRIPTION"
  | "ELIBRARY"
  | "PAYSTACK_FEE";

const STREAM_FILTER_OPTIONS: { key: StreamFilter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "SPARK_CREDITS", label: "Spark Credits" },
  { key: "PERSONAL_SUBSCRIPTION", label: "Personal Plans" },
  { key: "SUBSCRIPTION", label: "School Plans" },
  { key: "ELIBRARY", label: "E-Library" },
  { key: "PAYSTACK_FEE", label: "School Fees" },
];

function streamTone(stream: string): "indigo" | "emerald" | "amber" | "violet" | "cyan" | "slate" {
  switch (stream) {
    case "SPARK_CREDITS":
      return "amber";
    case "PERSONAL_SUBSCRIPTION":
    case "SUBSCRIPTION":
      return "emerald";
    case "PLATFORM_BOOK":
    case "MARKETPLACE_COMMISSION":
      return "violet";
    case "PAYSTACK_FEE":
      return "cyan";
    default:
      return "slate";
  }
}

export function RevenueTab() {
  const [range, setRange] = useState<AnalyticsRange>("12m");
  const [streamFilter, setStreamFilter] = useState<StreamFilter>("ALL");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: saKeys.revenue(range),
    queryFn: () => commerceApi.getRevenue(range),
  });

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn't load revenue ledger"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }
  if (isLoading || !data) return <DataTableSkeleton rows={6} />;

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
          {(["30d", "90d", "12m"] as AnalyticsRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                range === r
                  ? "bg-indigo-600 text-white"
                  : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              `studentspark-revenue-${range}`,
              data.recentTransactions.map((t) => ({
                Stream: t.stream,
                Title: t.title,
                Reference: t.reference,
                AmountNaira: Math.round((t.amountKobo || 0) / 100),
                Date: t.date,
              })),
            )
          }
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export Ledger CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          title="Total Platform Earnings"
          value={formatNairaFromKobo(s.totalPlatformRevenueKobo)}
          subtitle="Plans + Credits + Books + Fees"
          icon={Landmark}
          accent="indigo"
        />
        <KpiCard
          title="Subscriptions"
          value={formatNairaFromKobo(s.subscriptionRevenueKobo)}
          subtitle={`Schools: ${formatNairaFromKobo(s.institutionSubscriptionRevenueKobo ?? 0)} · Personal: ${formatNairaFromKobo(s.personalSubscriptionRevenueKobo ?? 0)}`}
          icon={TrendingUp}
          accent="emerald"
        />
        <KpiCard
          title="Spark Credits"
          value={formatNairaFromKobo(s.sparkCreditsRevenueKobo ?? 0)}
          subtitle={`${(s.sparkCreditsPurchaseCount ?? 0).toLocaleString()} credit pack purchases`}
          icon={Coins}
          accent="amber"
        />
        <KpiCard
          title="E-Library Revenue"
          value={formatNairaFromKobo(s.marketplacePlatformRevenueKobo)}
          subtitle={`GMV: ${formatNairaFromKobo(s.marketplaceGmvKobo)} · Direct Books: ${formatNairaFromKobo(s.platformDirectBookRevenueKobo)}`}
          icon={Wallet}
          accent="violet"
        />
        <KpiCard
          title="Paystack Convenience Fees"
          value={formatNairaFromKobo(s.paystackConvenienceFeeKobo)}
          subtitle="Verified Option B flat fee share"
          icon={CreditCard}
          accent="cyan"
        />
      </div>

      {/* Stacked Revenue Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
          Revenue Breakdown by Period (₦)
        </h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.chartSeries}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#94A3B8"
                strokeOpacity={0.18}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0F172A",
                  border: "1px solid #1E293B",
                  borderRadius: "12px",
                  color: "#F8FAFC",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar
                dataKey="subscriptionsNaira"
                stackId="rev"
                name="Subscriptions (₦)"
                fill="#6366F1"
              />
              <Bar
                dataKey="sparkCreditsNaira"
                stackId="rev"
                name="Spark Credits (₦)"
                fill="#F59E0B"
              />
              <Bar
                dataKey="marketplaceNaira"
                stackId="rev"
                name="E-Library Share (₦)"
                fill="#10B981"
              />
              <Bar
                dataKey="convenienceFeesNaira"
                stackId="rev"
                name="Paystack Fees (₦)"
                fill="#06B6D4"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent Revenue Ledger */}
      {(() => {
        const filteredTransactions = data.recentTransactions.filter((tx) => {
          if (streamFilter === "ALL") return true;
          if (streamFilter === "ELIBRARY") {
            return tx.stream === "PLATFORM_BOOK" || tx.stream === "MARKETPLACE_COMMISSION";
          }
          return tx.stream === streamFilter;
        });

        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Platform Revenue Entries
                <span className="ml-2 text-xs font-normal text-slate-500">
                  ({filteredTransactions.length})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {STREAM_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStreamFilter(opt.key)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      streamFilter === opt.key
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Stream</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5 text-right">Platform Share</th>
                    <th className="px-4 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-2.5">
                        <StatusBadge label={tx.stream} tone={streamTone(tx.stream)} />
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white">
                        {tx.title}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">
                        {tx.reference}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 tabular-nums">
                        {formatNairaFromKobo(tx.amountKobo)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {formatDateTime(tx.date)}
                      </td>
                    </tr>
                  ))}
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                        No platform revenue transactions recorded in this range yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
