"use client";

import React, { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  BookOpen,
  Landmark,
  Shield,
  Trophy,
  Wallet,
} from "lucide-react";
import { DataTableSkeleton } from "@/components/ui/DataState";
import { WithdrawalsTab } from "@/components/features/operations/WithdrawalsTab";
import { MarketplaceTab } from "@/components/features/operations/MarketplaceTab";
import { AuditLogsTab } from "@/components/features/operations/AuditLogsTab";
import { OlympiadsTab } from "@/components/features/operations/OlympiadsTab";
import { SupportHealthTab } from "@/components/features/operations/SupportHealthTab";

const RevenueTab = dynamic(
  () =>
    import("@/components/features/operations/RevenueTab").then(
      (m) => m.RevenueTab,
    ),
  { ssr: false, loading: () => <DataTableSkeleton rows={6} /> },
);

type OpsTab =
  | "revenue"
  | "withdrawals"
  | "marketplace"
  | "audit"
  | "olympiads"
  | "health";

const OPS_TABS: Array<{ key: OpsTab; label: string; icon: any }> = [
  { key: "revenue", label: "Revenue Ledger", icon: Landmark },
  { key: "withdrawals", label: "Payouts & Withdrawals", icon: Wallet },
  { key: "marketplace", label: "E-Library & AI Books", icon: BookOpen },
  { key: "audit", label: "Security & Audit Logs", icon: Shield },
  { key: "olympiads", label: "Academic Quality & Olympiads", icon: Trophy },
  { key: "health", label: "Support & System Health", icon: Activity },
];

function OperationsContent() {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab") as OpsTab | null;
  const [tab, setTab] = useState<OpsTab>(
    paramTab && OPS_TABS.some((t) => t.key === paramTab) ? paramTab : "revenue",
  );

  useEffect(() => {
    if (paramTab && OPS_TABS.some((t) => t.key === paramTab)) {
      setTab(paramTab);
    }
  }, [paramTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 text-xs">
        {OPS_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition-colors cursor-pointer ${
                tab === t.key
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "revenue" && <RevenueTab />}
      {tab === "withdrawals" && <WithdrawalsTab />}
      {tab === "marketplace" && <MarketplaceTab />}
      {tab === "audit" && <AuditLogsTab />}
      {tab === "olympiads" && <OlympiadsTab />}
      {tab === "health" && <SupportHealthTab />}
    </div>
  );
}

export default function OperationsPage() {
  return (
    <Suspense fallback={<DataTableSkeleton rows={6} />}>
      <OperationsContent />
    </Suspense>
  );
}
